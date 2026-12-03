import { ErrorScreen } from "@/components/ui/error-screen";

export default function NotFound() {
  return <ErrorScreen code={404} />;
}
