import type { ReactNode } from "react";

import Spinner from "../Spinner";

interface CardProps {
  title?: string;
  value: ReactNode;
  subtext?: string;
  loading?: boolean;
}

function Card({ title, value, subtext = "", loading }: CardProps) {
  return (
    <div className="grid grow rounded-2xl border border-gray-100 p-4 dark:border-slate-700">
      <span className="text-sm sm:text-base">{title}</span>
      <span className="text-xl sm:text-2xl">{!loading ? value : <Spinner className="h-5 w-5" />}</span>
      <span className="text-gray-500 dark:text-gray-400">{subtext}</span>
    </div>
  );
}

export default Card;
