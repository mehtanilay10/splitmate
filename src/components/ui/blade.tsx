'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cva, type VariantProps } from 'class-variance-authority'
import { X } from 'lucide-react'

import { cn } from '@/lib/utils'

const Blade = DialogPrimitive.Root
const BladeTrigger = DialogPrimitive.Trigger
const BladeClose = DialogPrimitive.Close
const BladePortal = DialogPrimitive.Portal

const BladeOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-50 overscroll-contain bg-black/70 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className
    )}
    {...props}
  />
))
BladeOverlay.displayName = 'BladeOverlay'

const bladeVariants = cva(
  'fixed z-50 flex flex-col overscroll-contain border-border bg-card text-card-foreground shadow-2xl outline-none transition ease-editorial data-[state=closed]:duration-200 data-[state=open]:duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out',
  {
    variants: {
      size: {
        sm: 'inset-y-0 right-0 h-dvh w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-md',
        md: 'inset-y-0 right-0 h-dvh w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-lg',
        lg: 'inset-y-0 right-0 h-dvh w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-xl',
        xl: 'inset-y-0 right-0 h-dvh w-full border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-2xl',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  }
)

export interface BladeContentProps
  extends
    React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>,
    VariantProps<typeof bladeVariants> {
  hideCloseButton?: boolean
}

const BladeContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  BladeContentProps
>(({ size = 'md', hideCloseButton = false, className, children, ...props }, ref) => (
  <BladePortal>
    <BladeOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(bladeVariants({ size }), className)}
      {...props}
    >
      {children}
      {!hideCloseButton && (
        <DialogPrimitive.Close
          type="button"
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Close panel"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </DialogPrimitive.Close>
      )}
    </DialogPrimitive.Content>
  </BladePortal>
))
BladeContent.displayName = 'BladeContent'

const BladeHeader = ({ className, children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn('shrink-0 border-b border-border/80 bg-card px-5 py-4 pr-14 sm:px-6', className)}
    {...props}
  >
    <div className="space-y-1">{children}</div>
  </div>
)
BladeHeader.displayName = 'BladeHeader'

const BladeBody = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'blade-scroll flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6',
      className
    )}
    {...props}
  />
)
BladeBody.displayName = 'BladeBody'

const BladeFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'grid grid-cols-2 gap-2 border-t border-border/80 bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:flex sm:flex-row sm:items-center sm:justify-end sm:px-6 [&>*:only-child]:col-span-2',
      className
    )}
    {...props}
  />
)
BladeFooter.displayName = 'BladeFooter'

const BladeTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('text-lg font-medium tracking-tight text-foreground', className)}
    {...props}
  />
))
BladeTitle.displayName = 'BladeTitle'

const BladeDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
))
BladeDescription.displayName = 'BladeDescription'

export {
  Blade,
  BladePortal,
  BladeOverlay,
  BladeTrigger,
  BladeClose,
  BladeContent,
  BladeHeader,
  BladeBody,
  BladeFooter,
  BladeTitle,
  BladeDescription,
}
