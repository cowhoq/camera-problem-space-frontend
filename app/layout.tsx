import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const imageUrl = `${protocol}://${host}/og.png`;
  return {
    title: "视联网全链路问题空间",
    description: "沿软件五层与硬件分类逐级展开的视联网全链路问题空间",
    icons: { icon: "/favicon.svg" },
    openGraph: { title: "视联网全链路问题空间", description: "软件五层与硬件分类故障思维导图", images: [imageUrl] },
    twitter: { card: "summary_large_image", title: "视联网全链路问题空间", description: "软件五层与硬件分类故障思维导图", images: [imageUrl] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
