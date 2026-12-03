import { ErrorScreen } from "@/components/ui/error-screen";

export default function ForbiddenPage() {
  return <ErrorScreen code={403} />;
}
