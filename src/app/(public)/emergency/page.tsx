import type { Metadata } from "next";
import Emergency from "./emergency";
export const metadata: Metadata = { title: "Emergency numbers" };
export default function Page() { return <Emergency />; }
