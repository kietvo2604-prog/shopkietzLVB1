import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { crypto } from "https://deno.land/std@0.168.0/crypto/mod.ts";
import { encode as hexEncode } from "https://deno.land/std@0.168.0/encoding/hex.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const DEFAULT_MUATHETOT_KEY = "3193627e181a2bd073284292c910cd29";

async function md5(message: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest("MD5", msgUint8);
  return new TextDecoder().decode(hexEncode(new Uint8Array(hashBuffer))).toLowerCase();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const MUATHETOT_PARTNER_KEY =
      Deno.env.get("MUATHETOT_PARTNER_KEY") || DEFAULT_MUATHETOT_KEY;
    const TSR_PARTNER_KEY = Deno.env.get("TSR_PARTNER_KEY");
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Parse callback data - hỗ trợ GET query params, form-urlencoded hoặc JSON
    let data: Record<string, string> = {};
    const url = new URL(req.url);
    url.searchParams.forEach((value, key) => {
      data[key] = value;
    });

    const contentType = req.headers.get("content-type") || "";
    if (req.method !== "GET") {
      if (contentType.includes("application/x-www-form-urlencoded")) {
        const formData = await req.formData();
        formData.forEach((value, key) => {
          data[key] = value.toString();
        });
      } else if (contentType.includes("application/json")) {
        const jsonBody = await req.json();
        Object.entries(jsonBody || {}).forEach(([key, value]) => {
          if (value !== undefined && value !== null) {
            data[key] = String(value);
          }
        });
      } else {
        const body = await req.text();
        if (body.trim()) {
          new URLSearchParams(body).forEach((value, key) => {
            data[key] = value;
          });
        }
      }
    }

    console.log("Card callback received:", data);

    const {
      status,
      request_id,
      declared_value,
      value,
      amount,
      code: card_code,
      serial: card_serial,
      callback_sign,
      message,
    } = data;

    if (!request_id) {
      return new Response(
        JSON.stringify({ error: "Missing request_id" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify callback_sign nếu có partner_key
    const partnerKeys = [MUATHETOT_PARTNER_KEY, TSR_PARTNER_KEY].filter(
      (k): k is string => Boolean(k)
    );
    if (partnerKeys.length > 0 && callback_sign && card_code && card_serial) {
      const validSigns = await Promise.all(
        partnerKeys.map((key) => md5(key + card_code + card_serial))
      );
      if (!validSigns.includes(callback_sign.toLowerCase())) {
        console.error("Invalid callback_sign!", { received: callback_sign });
        return new Response(
          JSON.stringify({ error: "Invalid signature" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Tìm đơn nạp theo request_id
    const { data: topupRequest, error: findError } = await supabase
      .from("topup_requests")
      .select("*")
      .eq("request_id", request_id)
      .single();

    if (findError || !topupRequest) {
      console.error("Topup request not found for request_id:", request_id);
      return new Response(
        JSON.stringify({ error: "Request not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Đã xử lý rồi thì bỏ qua để chống cộng trùng
    if (topupRequest.status !== "pending") {
      return new Response(
        JSON.stringify({ success: true, message: "Already processed" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cardStatus = parseInt(status || "0");
    const actualValue = parseInt(value || amount || "0");
    const declaredVal = parseInt(declared_value || "0");

    // Status codes: 1 = đúng mệnh giá, 2 = sai mệnh giá, 3/khác = lỗi
    if (cardStatus === 1 || cardStatus === 2) {
      const creditAmount = Math.floor(actualValue * 0.8);

      const { data: profile } = await supabase
        .from("profiles")
        .select("balance")
        .eq("user_id", topupRequest.user_id)
        .single();

      if (profile) {
        await supabase
          .from("profiles")
          .update({ balance: Number(profile.balance || 0) + creditAmount })
          .eq("user_id", topupRequest.user_id);
      }

      const resultNote =
        cardStatus === 2
          ? `Thẻ đúng nhưng sai mệnh giá. Khai báo: ${declaredVal}, Thực tế: ${actualValue}. Cộng ${creditAmount}đ`
          : `Thẻ hợp lệ. Mệnh giá: ${actualValue}. Cộng ${creditAmount}đ`;

      await supabase
        .from("topup_requests")
        .update({
          status: "approved",
          card_result: JSON.stringify({ ...data, credit_amount: creditAmount }),
          note: `${topupRequest.note || ""} | ${resultNote}`,
          amount: actualValue,
        })
        .eq("id", topupRequest.id);

      console.log(`Card approved for user ${topupRequest.user_id}: +${creditAmount}đ`);
    } else {
      await supabase
        .from("topup_requests")
        .update({
          status: "rejected",
          card_result: JSON.stringify(data),
          note: `${topupRequest.note || ""} | Thẻ không hợp lệ: ${message || "Thẻ sai hoặc đã sử dụng"}`,
        })
        .eq("id", topupRequest.id);

      console.log(`Card rejected for user ${topupRequest.user_id}`);
    }

    return new Response(
      JSON.stringify({ success: true }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("card-callback error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
