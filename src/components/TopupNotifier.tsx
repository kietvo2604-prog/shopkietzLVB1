import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

/**
 * Lắng nghe realtime thay đổi trên topup_requests của user hiện tại.
 * - Bắn toast khi nạp thẻ chuyển từ pending -> approved.
 * - Bắn toast khi SePay insert trực tiếp đơn mới với status = approved.
 * - Bỏ qua im lặng các giao dịch bị từ chối (rejected).
 */
const TopupNotifier = () => {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;

    const showSuccessToast = (record: any) => {
      const amount = Number(record?.amount || 0);
      const method = record?.method ? ` (${record.method})` : "";
      toast.success(`💰 Nạp tiền thành công!${method}`, {
        description: `Tài khoản đã được cộng ${amount.toLocaleString("vi-VN")}đ`,
        duration: 8000,
      });
    };

    const channel = supabase
      .channel(`topup-notify-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "topup_requests",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const newRecord = payload.new as any;
          if (newRecord?.status === "approved") {
            showSuccessToast(newRecord);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "topup_requests",
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const newRecord = payload.new as any;
          const oldRecord = payload.old as any;

          if (oldRecord?.status !== "approved" && newRecord?.status === "approved") {
            showSuccessToast(newRecord);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  return null;
};

export default TopupNotifier;
