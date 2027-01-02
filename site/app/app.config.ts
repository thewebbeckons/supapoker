export default defineAppConfig({
  ui: {
    colors: {
      primary: "signal",
      neutral: "zinc",
    },
    button: {
      slots: {
        base:
          "cursor-pointer font-medium tracking-[-0.01em] inline-flex items-center justify-center gap-2 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors disabled:cursor-not-allowed disabled:opacity-75",
      },
      compoundVariants: [
        {
          // The one loud control on a screen: a light plate with a cut corner.
          color: "primary",
          variant: "solid",
          class: "plate bg-inverted text-inverted hover:bg-white active:bg-white disabled:bg-inverted aria-disabled:bg-inverted",
        },
      ],
    },
    card: {
      slots: {
        root: "bg-muted ring-default",
      },
    },
    badge: {
      defaultVariants: {
        variant: "subtle",
      },
    },
    container: {
      base: "max-w-[75rem]",
    },
  },
});
