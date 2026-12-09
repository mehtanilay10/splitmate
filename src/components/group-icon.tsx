import {
  Briefcase,
  Car,
  Coffee,
  Gamepad2,
  Home,
  Mountain,
  Music,
  PartyPopper,
  PawPrint,
  Plane,
  Receipt,
  ShoppingCart,
  Tent,
  Umbrella,
  Utensils,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const ICON_MAP = {
  receipt: Receipt,
  '🧾': Receipt,
  home: Home,
  '🏠': Home,
  plane: Plane,
  '✈️': Plane,
  utensils: Utensils,
  '🍽️': Utensils,
  cart: ShoppingCart,
  '🛒': ShoppingCart,
  car: Car,
  '🚗': Car,
  zap: Zap,
  '⚡': Zap,
  coffee: Coffee,
  '☕': Coffee,
  party: PartyPopper,
  '🎉': PartyPopper,
  umbrella: Umbrella,
  '🏖️': Umbrella,
  mountain: Mountain,
  '🏔️': Mountain,
  tent: Tent,
  '🏕️': Tent,
  briefcase: Briefcase,
  '💼': Briefcase,
  gamepad: Gamepad2,
  '🎮': Gamepad2,
  music: Music,
  '🎵': Music,
  paw: PawPrint,
  '🐾': PawPrint,
} as const

export function GroupIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && ICON_MAP[name as keyof typeof ICON_MAP]) || Receipt

  return (
    <Icon
      className={cn('h-4 w-4 shrink-0 text-foreground', className)}
      strokeWidth={1.5}
      aria-hidden="true"
    />
  )
}
