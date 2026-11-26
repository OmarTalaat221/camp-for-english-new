import { Link } from "react-router-dom";
import { Badge, Tooltip } from "antd";
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { useChatInbox } from "./useChatInbox";

// Chats waiting on a reply, in the top bar. Live from the same rooms the
// Messages screen lists (the old bell asked a chat server nobody writes to
// any more).
export default function ChatBell() {
  const { adminId } = useAuth();
  const { unreadCount } = useChatInbox({ adminId, withDetails: false });
  return (
    <Tooltip title={unreadCount ? `${unreadCount} chat${unreadCount === 1 ? "" : "s"} with new messages` : "Messages"}>
      <Link
        to="/chats"
        className="relative grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-teal-900"
        aria-label="Messages"
      >
        <Badge count={unreadCount} size="small" overflowCount={99} offset={[2, -2]} color="#EB5E28">
          <MessageCircle size={19} />
        </Badge>
      </Link>
    </Tooltip>
  );
}
