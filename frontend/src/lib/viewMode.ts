export type ViewMode = "simple" | "detailed";

export const VIEW_COOKIE = "tf-view";

export function asViewMode(value: string | undefined): ViewMode | null {
  return value === "simple" || value === "detailed" ? value : null;
}
