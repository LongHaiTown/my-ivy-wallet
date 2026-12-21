import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useSettings } from "@/lib/settings";

/**
 * Application toast container synchronized with the current desktop theme.
 */
function Toaster(props: ToasterProps) {
  const {
    settings: { theme },
  } = useSettings();

  const sonnerTheme: ToasterProps["theme"] =
    theme === "auto" ? "system" : theme;

  return (
    <Sonner
      theme={sonnerTheme}
      position="bottom-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            "rounded-2xl border border-border bg-card text-card-foreground shadow-lg font-sans text-xs",
          description: "text-muted-foreground text-xs",
        },
      }}
      {...props}
    />
  );
}

export { Toaster };
