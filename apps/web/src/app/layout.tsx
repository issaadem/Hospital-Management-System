import type { Metadata } from "next"
import { Noto_Sans_Ethiopic, Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
})

const ethiopic = Noto_Sans_Ethiopic({
  subsets: ["ethiopic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ethiopic",
  display: "swap",
})

export const metadata: Metadata = {
  title: "Hospital Management System",
  description: "Multi-branch hospital and clinic management system",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="am" className={`${jakarta.variable} ${ethiopic.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
