if (body.topup_request_id) {
  const { error: updateError } = await supabase
    .from("topup_requests")
    .update({
      request_id,
      status: "pending",
      note: `API: ${provider === "thesieure" ? "thesieure.com" : "muathetot.vn"} | Seri: ${cleanSerial} | Mã: ${cleanCode} | Mệnh giá: ${faceValue.toLocaleString("vi-VN")}đ`,
      card_result: JSON.stringify({ provider, ...result }),
    })
    .eq("id", body.topup_request_id);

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
    method: `Thẻ cào ${String(telco).toUpperCase()}`,
    status: "pending",
    note: `API: ${provider === "thesieure" ? "thesieure.com" : "muathetot.vn"} | Seri: ${cleanSerial} | Mã: ${cleanCode}`,
    card_result: JSON.stringify({ provider, ...result }),
    created_at: new Date().toISOString(),
  });

  if (insertError) {
    console.error("Insert error:", insertError);
  }
}
