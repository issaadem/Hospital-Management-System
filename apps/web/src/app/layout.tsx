import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Hospital Management System",
  description: "Multi-branch hospital and clinic management system",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="am">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Noto+Sans+Ethiopic:wght@400;500;600;700&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  )
}