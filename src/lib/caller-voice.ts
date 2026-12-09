"use client";
// A real human voice for the fake call (D35): recorded once on this phone (her mother, a friend or herself)
// and kept in this browser's IndexedDB. Never uploaded.
import { del, get, set } from "idb-keyval";
const KEY = "raksha.callerVoice";
export const getCallerVoice = () => get<Blob>(KEY).catch(() => undefined);
export const saveCallerVoice = (b: Blob) => set(KEY, b);
export const deleteCallerVoice = () => del(KEY);
