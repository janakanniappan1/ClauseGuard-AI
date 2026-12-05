import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return (
    <div
      className={`rounded-[16px] border border-[#E7EDE9] bg-white p-6 shadow-[0_1px_2px_rgba(23,43,39,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}

