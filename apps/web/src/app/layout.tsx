import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Hospital Management System",
  description: "Multi-branch hospital and clinic management system",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="am">
      <body>{children}</body>
    </html>
  )
}