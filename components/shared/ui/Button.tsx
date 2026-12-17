import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-medium tracking-[0.16em] uppercase transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-ivory disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        primary:
          "bg-burgundy text-ivory border border-burgundy hover:bg-deep-burgundy hover:border-deep-burgundy shadow-sm",
        secondary:
          "bg-transparent text-charcoal border border-charcoal/30 hover:border-burgundy hover:text-burgundy",
        ivoryOutline:
          "bg-transparent text-ivory border border-ivory/45 hover:bg-ivory hover:text-deep-burgundy",
        gold: "bg-gold text-deep-burgundy border border-gold hover:bg-gold-light hover:border-gold-light",
        ghost: "bg-transparent text-charcoal hover:bg-ivory-muted/70",
      },
      size: {
        default: "h-11 px-7 py-2.5",
        sm: "h-9 px-5 text-[11px]",
        lg: "h-12 px-6 text-[11px] xl:px-7 xl:text-xs",
        icon: "h-10 w-10 tracking-normal",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
