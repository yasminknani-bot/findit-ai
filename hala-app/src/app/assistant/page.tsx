import { AssistantChat } from "@/components/AssistantChat";
import { requireUser } from "@/lib/auth/session";
import { localToday } from "@/lib/text";

export default async function AssistantPage() {
  await requireUser();
  return (
    <div className="space-y-4">
      <h1>העוזר החכם</h1>
      <p className="text-muted">כותבים במילים רגילות מה אבד או נמצא. העוזר מזהה פרטים, שואל על מה שחסר ומכין טיוטה.</p>
      <AssistantChat today={localToday()} />
    </div>
  );
}
