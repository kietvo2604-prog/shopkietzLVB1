import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-api-key, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const rawBody = await req.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      return new Response(
        JSON.stringify({ error: "Invalid JSON body" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Hỗ trợ xác thực qua header (SePay API Key / Bearer / x-api-key) hoặc secret_key trong body
    const webhookSecret = Deno.env.get("TOPUP_WEBHOOK_SECRET") || Deno.env.get("SEPAY_WEBHOOK_SECRET");
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.toLowerCase().startsWith("apikey ")
      ? authHeader.slice(7).trim()
      : authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const headerApiKey = (req.headers.get("x-api-key") || "").trim();
    const providedSecret = String(rawBody.secret_key || bearerToken || headerApiKey || "").trim();

    if (webhookSecret && providedSecret !== webhookSecret) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Bỏ qua nếu là giao dịch chuyển tiền ra
    const transferType = String(rawBody.transferType || rawBody.transfer_type || "in").toLowerCase();
    if (transferType === "out") {
      return new Response(
        JSON.stringify({ success: true, ignored: true, reason: "Outgoing transfer ignored" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const transferContent = String(
      rawBody.content ?? rawBody.transfer_content ?? rawBody.description ?? ""
    ).trim();
    const rawAmount = rawBody.transferAmount ?? rawBody.transfer_amount ?? rawBody.amount ?? 0;
    const amount = Number(rawAmount);
    const sepayTxId = String(rawBody.id ?? rawBody.referenceCode ?? rawBody.code ?? "").trim();

    if (!transferContent || !Number.isFinite(amount) || amount <= 0) {
      return new Response(
        JSON.stringify({
          error: "Missing or invalid fields. Required transfer content and amount > 0",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Tách mã NNQxxx (có thể có khoảng trắng hoặc dấu gạch dưới sau NNQ)
    const normalizedText = transferContent.toUpperCase().replace(/[^A-Z0-9]/g, " ");
    const match = normalizedText.match(/\bNNQ\s*0*([0-9]{1,6})\b/);
    if (!match) {
      return new Response(
        JSON.stringify({ error: "No valid NNQ code found in transfer content", transfer_content: transferContent }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const digits = match[1];
    const nnqCode = `NNQ${digits.padStart(3, "0")}`;

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Chống cộng tiền trùng nếu SePay gửi lại cùng mã giao dịch
    if (sepayTxId) {
      const { data: existingTx } = await supabase
        .from("topup_requests")
        .select("id")
        .ilike("note", `%SePayID: ${sepayTxId}%`)
        .limit(1);

      if (existingTx && existingTx.length > 0) {
        return new Response(
          JSON.stringify({ success: true, duplicate: true, message: "Transaction already processed" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // Tìm user theo transfer_code (hỗ trợ khớp chính xác hoặc không phân biệt hoa thường)
    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("user_id, balance, display_name, transfer_code")
      .ilike("transfer_code", nnqCode)
      .limit(1);

    const profile = profiles?.[0];
    if (profileError || !profile) {
      return new Response(
        JSON.stringify({ error: "No user found with transfer code: " + nnqCode }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const creditAmount = Math.round(amount);
    const noteText = sepayTxId
      ? `SePayID: ${sepayTxId} | Nội dung: ${transferContent} | Số tiền: ${creditAmount.toLocaleString("vi-VN")}đ`
      : `Nội dung: ${transferContent} | Số tiền: ${creditAmount.toLocaleString("vi-VN")}đ`;

    const { error: insertError } = await supabase.from("topup_requests").insert({
      user_id: profile.user_id,
      amount: creditAmount,
      method: "SePay tự động",
      status: "approved",
      note: noteText,
    });

    if (insertError) {
      console.error("Insert topup error:", insertError);
      return new Response(
        JSON.stringify({ error: "Failed to create topup record" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const newBalance = Number(profile.balance || 0) + creditAmount;
    const { error: updateError } = await supabase
      .from("profiles")
      .update({ balance: newBalance })
      .eq("user_id", profile.user_id);

    if (updateError) {
      console.error("Update balance error:", updateError);
      return new Response(
        JSON.stringify({ error: "Failed to update balance" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`✅ SePay nạp thành công: ${nnqCode} → ${profile.display_name} → +${creditAmount}đ`);

    return new Response(
      JSON.stringify({
        success: true,
        transfer_code: nnqCode,
        user: profile.display_name,
        amount: creditAmount,
        new_balance: newBalance,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("bank-callback error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
