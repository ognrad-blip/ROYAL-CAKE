import { Suspense } from "react";
import { Projektant } from "./Projektant";

export const metadata = {
  title: "Alat za projektovanje torte",
  description: "Dušankin alat: torta u 3D, mere, težina i radni list pre izrade.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <div className="glow relative z-10 min-h-[80svh]">
      <Suspense>
        <Projektant />
      </Suspense>
    </div>
  );
}
