import type { Metadata } from "next";
import "./globals.css";
import Chatbot from "@/components/Chatbot";

export const metadata: Metadata = {
  title: "Louisiana School District Health Map",
  description:
    "Where Louisiana's school need, economic opportunity, and student equity intersect.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-white text-slate-900 antialiased">
        {children}
        <Chatbot />
      </body>
    </html>
  );
}
