import type { Metadata } from "next";
import { DeviceApp } from "@/components/device/DeviceApp";

export const metadata: Metadata = { title: "SOS on this phone" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <DeviceApp>{children}</DeviceApp>;
}
