import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MUATHETOT_PARTNER_ID = "1119454813";
const MUATHETOT_PARTNER_KEY = "3193627e181a2bd073284292c910cd29";
const MUATHETOT_ENDPOINT = "https://muathetot.vn/chargingws/v2";

function md5Hex(input: string): string {
  function rotl(x: number, n: number): number {
    return (x << n) | (x >>> (32 - n));
  }

  function add(x: number, y: number): number {
    const lsw = (x & 0xffff) + (y & 0xffff);
    const msw = (x >>> 16) + (y >>> 16) + (lsw >>> 16);
    return (msw << 16) | (lsw & 0xffff);
  }

  function cmn(q: number, a: number, b: number, x: number, s: number, t: number): number {
    return add(rotl(add(add(a, q), add(x, t)), s), b);
  }

  function ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
    return cmn((b & c) | (~b & d), a, b, x, s, t);
  }

  function gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
    return cmn((b & d) | (c & ~d), a, b, x, s, t);
  }

  function hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
    return cmn(b ^ c ^ d, a, b, x, s, t);
  }

  function ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
    return cmn(c ^ (b | ~d), a, b, x, s, t);
  }

  const utf8 = new TextEncoder().encode(input);
  const wordCount = (((utf8.length + 8) >>> 6) + 1) * 16;
  const x = new Int32Array(wordCount);

  for (let i = 0; i < utf8.length; i++) {
    x[i >>> 2] |= utf8[i] << ((i % 4) * 8);
  }
  x[utf8.length >>> 2] |= 0x80 << ((utf8.length % 4) * 8);
  x[wordCount - 2] = utf8.length * 8;

  let a = 1732584193;
  let b = -271733879;
  let c = -1732584194;
  let d = 271733878;

  for (let i = 0; i < wordCount; i += 16) {
    const olda = a;
    const oldb = b;
    const oldc = c;
    const oldd = d;

    a = ff(a, b, c, d, x[i + 0], 7, -680876936);
    d = ff(d, a, b, c, x[i + 1], 12, -389564586);
    c = ff(c, d, a, b, x[i + 2], 17, 606105819);
    b = ff(b, c, d, a, x[i + 3], 22, -1044525330);
    a = ff(a, b, c, d, x[i + 4], 7, -176418897);
    d = ff(d, a, b, c, x[i + 5], 12, 1200080426);
    c = ff(c, d, a, b, x[i + 6], 17, -1473231341);
    b = ff(b, c, d, a, x[i + 7], 22, -45705983);
    a = ff(a, b, c, d, x[i + 8], 7, 1770035416);
    d = ff(d, a, b, c, x[i + 9], 12, -1958414417);
    c = ff(c, d, a, b, x[i + 10], 17, -42063);
    b = ff(b, c, d, a, x[i + 11], 22, -1990404162);
    a = ff(a, b, c, d, x[i + 12], 7, 1804603682);
    d = ff(d, a, b, c, x[i + 13], 12, -40341101);
    c = ff(c, d, a, b, x[i + 14], 17, -1502002290);
    b = ff(b, c, d, a, x[i + 15], 22, 1236535329);

    a = gg(a, b, c, d, x[i + 1], 5, -165796510);
    d = gg(d, a, b, c, x[i + 6], 9, -1069501632);
    c = gg(c, d, a, b, x[i + 11], 14, 643717713);
    b = gg(b, c, d, a, x[i + 0], 20, -373897302);
    a = gg(a, b, c, d, x[i + 5], 5, -701558691);
    d = gg(d, a, b, c, x[i + 10], 9, 38016083);
    c = gg(c, d, a, b, x[i + 15], 14, -660478335);
    b = gg(b, c, d, a, x[i + 4], 20, -405537848);
    a = gg(a, b, c, d, x[i + 9], 5, 568446438);
    d = gg(d, a, b, c, x[i + 14], 9, -1019803690);
    c = gg(c, d, a, b, x[i + 3], 14, -187363961);
    b = gg(b, c, d, a, x[i + 8], 20, 1163531501);
    a = gg(a, b, c, d, x[i + 13], 5, -1444681467);
    d = gg(d, a, b, c, x[i + 2], 9, -51403784);
    c = gg(c, d, a, b, x[i + 7], 14, 1735328473);
    b = gg(b, c, d, a, x[i + 12], 20, -1926607734);

    a = hh(a, b, c, d, x[i + 5], 4, -378558);
    d = hh(d, a, b, c, x[i + 8], 11, -2022574463);
    c = hh(c, d, a, b, x[i + 11], 16, 1839030562);
    b = hh(b, c, d, a, x[i + 14], 23, -35309556);
    a = hh(a, b, c, d, x[i + 1], 4, -1530992060);
    d = hh(d, a, b, c, x[i + 4], 11, 1272893353);
    c = hh(c, d, a, b, x[i + 7], 16, -155497632);
    b = hh(b, c, d, a, x[i + 10], 23, -1094730640);
    a = hh(a, b, c, d, x[i + 13], 4, 681279174);
    d = hh(d, a, b, c, x[i + 0], 11, -358537222);
    c = hh(c, d, a, b, x[i + 3], 16, -722521979);
    b = hh(b, c, d, a, x[i + 6], 23, 76029189);
    a = hh(a, b, c, d, x[i + 9], 4, -640364487);
    d = hh(d, a, b, c, x[i + 12], 11, -421815835);
    c = hh(c, d, a, b, x[i + 15], 16, 530742520);
    b = hh(b, c, d, a, x[i + 2], 23, -995338651);

    a = ii(a, b, c, d, x[i + 0], 6, -198630844);
    d = ii(d, a, b, c, x[i + 7], 10, 1126891415);
    c = ii(c, d, a, b, x[i + 14], 15, -1416354905);
    b = ii(b, c, d, a, x[i + 5], 21, -57434055);
    a = ii(a, b, c, d, x[i + 12], 6, 1700485571);
    d = ii(d, a, b, c, x[i + 3], 10, -1894986606);
    c = ii(c, d, a, b, x[i + 10], 15, -1051523);
    b = ii(b, c, d, a, x[i + 1], 21, -2054922799);
    a = ii(a, b, c, d, x[i + 8], 6, 1873313359);
    d = ii(d, a, b, c, x[i + 15], 10, -30611744);
    c = ii(c, d, a, b, x[i + 6], 15, -1560198380);
    b = ii(b, c, d, a, x[i + 13], 21, 1309151649);
    a = ii(a, b, c, d, x[i + 4], 6, -145523070);
    d = ii(d, a, b, c, x[i + 11], 10, -1120210379);
    c = ii(c, d, a, b, x[i + 2], 15, 718787259);
    b = ii(b, c, d, a, x[i + 9], 21, -343485551);

    a = add(a, olda);
    b = add(b, oldb);
    c = add(c, oldc);
    d = add(d, oldd);
  }

  const words = [a, b, c, d];
  let hex = "";
  for (let i = 0; i < words.length; i++) {
    for (let j = 0; j < 4; j++) {
      hex += ((words[i] >>> (j * 8)) & 0xff).toString(16).padStart(2, "0");
    }
  }
  return hex.toLowerCase();
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const user_id = body.user_id;
    const telco = body.telco;
    const code = body.code;
    const serial = body.serial;
    const rawValue = body.face_value ?? body.amount;
    const topupRequestId = body.topup_request_id;

    if (!user_id || !telco || !code || !serial || !rawValue) {
      return new Response(
        JSON.stringify({ success: false, message: "Thiếu thông tin" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { data: apiSetting } = await supabase
      .from("shop_settings")
      .select("value")
      .eq("key", "charge_card_api")
      .maybeSingle();

    const provider = apiSetting?.value === "thesieure" ? "thesieure" : "muathetot";
    const partnerId = String(
      provider === "thesieure"
        ? Deno.env.get("TSR_PARTNER_ID") || "13610068333"
        : Deno.env.get("MUATHETOT_PARTNER_ID") || MUATHETOT_PARTNER_ID
    );
    const partnerKey =
      provider === "thesieure"
        ? Deno.env.get("TSR_PARTNER_KEY")
        : Deno.env.get("MUATHETOT_PARTNER_KEY") || MUATHETOT_PARTNER_KEY;

    if (!partnerKey) {
      return new Response(
        JSON.stringify({ success: false, message: `Thiếu Partner Key cho ${provider}` }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const cleanCode = String(code).trim();
    const cleanSerial = String(serial).trim();
    const faceValue = parseInt(String(rawValue), 10);
    const request_id = `SHOPKIETZ_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const command = "charging";
    const telcoUpper = String(telco).trim().toUpperCase();

    const signHex =
      provider === "thesieure"
        ? md5Hex(partnerKey + cleanCode + cleanSerial)
        : md5Hex(
            partnerKey +
              cleanCode +
              command +
              partnerId +
              request_id +
              cleanSerial +
              telcoUpper
          );

    const endpoint =
      provider === "thesieure" ? "https://thesieure.com/api/card" : MUATHETOT_ENDPOINT;

    const params: Record<string, string> =
      provider === "thesieure"
        ? {
            partner_id: partnerId,
            telco: String(telco).toLowerCase(),
            code: cleanCode,
            serial: cleanSerial,
            face_value: String(faceValue),
            request_id,
            sign: signHex,
          }
        : {
            command,
            partner_id: partnerId,
            request_id,
            telco: telcoUpper,
            amount: String(faceValue),
            serial: cleanSerial,
            code: cleanCode,
            sign: signHex,
          };

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
    });

    const result = await response.json();
    console.log(`${provider} Response:`, result);

    const providerDomain = provider === "thesieure" ? "thesieure.com" : "muathetot.vn";
    const formattedNote = `API: ${providerDomain} | Seri: ${cleanSerial} | Mã: ${cleanCode} | Mệnh giá: ${faceValue.toLocaleString("vi-VN")}đ`;

    if (topupRequestId) {
      const { error: updateError } = await supabase
        .from("topup_requests")
        .update({
          request_id,
          status: "pending",
          note: formattedNote,
          card_result: JSON.stringify({ provider, ...result }),
        })
        .eq("id", topupRequestId);

      if (updateError) {
        console.error("Update error:", updateError);
      }
    } else {
      const { error: insertError } = await supabase.from("topup_requests").insert({
        user_id,
        request_id,
        telco: String(telco).toLowerCase(),
        code: cleanCode,
        serial: cleanSerial,
        declared_value: faceValue,
        amount: faceValue,
        method: `Thẻ cào ${telcoUpper}`,
        status: "pending",
        note: formattedNote,
        card_result: JSON.stringify({ provider, ...result }),
        created_at: new Date().toISOString(),
      });

      if (insertError) {
        console.error("Insert error:", insertError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Đã gửi thẻ thành công",
        request_id,
        provider,
        api_result: result,
        tsr_response: result,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Charge card error:", error);
    return new Response(
      JSON.stringify({ success: false, message: "Lỗi hệ thống" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
