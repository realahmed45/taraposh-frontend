import { Unfinished } from "@/components/store/Constellation";

export default function Loading() {
  return (
    <div className="grid min-h-[50dvh] place-items-center" role="status">
      <Unfinished />
      <span className="sr-only">Loading</span>
    </div>
  );
}
