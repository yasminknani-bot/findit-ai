import { notFound } from "next/navigation";
import { NotFound } from "./errors";

export async function orNotFound<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof NotFound) notFound();
    throw e;
  }
}
