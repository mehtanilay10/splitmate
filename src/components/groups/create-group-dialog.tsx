'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { z } from 'zod'
import {
  Blade,
  BladeBody,
  BladeContent,
  BladeDescription,
  BladeFooter,
  BladeHeader,
  BladeTitle,
  BladeTrigger,
} from '@/components/ui/blade'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { GroupIcon } from '@/components/group-icon'
import { useToast } from '@/hooks/use-toast'
import {
  DEFAULT_GROUP_CURRENCY,
  GROUP_CURRENCIES,
  GROUP_ICON_COLORS,
  GROUP_ICON_KEYS,
  getRandomGroupIconColor,
  getRandomGroupIconKey,
} from '@/lib/group-icons'
import { Loader2, RefreshCw, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

const createGroupSchema = z.object({
  name: z
    .string()
    .min(1, 'Group name is required')
    .max(100, 'Group name must be less than 100 characters'),
  description: z.string().max(500, 'Description must be less than 500 characters').optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  iconEmoji: z.string().min(1).max(16),
  iconColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
})

interface CreateGroupDialogProps {
  children: React.ReactNode
}

export function CreateGroupDialog({ children }: CreateGroupDialogProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [currency, setCurrency] = useState(DEFAULT_GROUP_CURRENCY)
  const [iconKey, setIconKey] = useState(() => getRandomGroupIconKey())
  const [iconColor, setIconColor] = useState(() => getRandomGroupIconColor())
  const [nameError, setNameError] = useState<string | null>(null)
  const router = useRouter()
  const { toast } = useToast()

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      setIconKey(getRandomGroupIconKey())
      setIconColor(getRandomGroupIconColor())
      setCurrency(DEFAULT_GROUP_CURRENCY)
      setNameError(null)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setNameError(null)

    try {
      const data = createGroupSchema.parse({
        name: name.trim(),
        description: description.trim() || undefined,
        currency,
        iconEmoji: iconKey,
        iconColor,
      })

      setLoading(true)

      const response = await fetch('/api/groups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create group')
      }

      const group = await response.json()

      toast({
        title: 'Group created',
        description: `"${group.name}" is ready for shared expenses.`,
      })

      setName('')
      setDescription('')
      setOpen(false)

      router.push(`/groups/${group.id}`)
      router.refresh()
    } catch (error) {
      if (error instanceof z.ZodError) {
        setNameError(error.issues[0]?.message || 'Check the group details')
      } else {
        toast({
          title: 'Error',
          description: error instanceof Error ? error.message : 'Failed to create group',
          variant: 'destructive',
        })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <Blade open={open} onOpenChange={handleOpenChange}>
      <BladeTrigger asChild>{children}</BladeTrigger>
      <BladeContent size="sm" aria-labelledby="create-group-blade-title">
        <BladeHeader>
          <div className="flex items-center gap-2 text-xs font-medium text-foreground">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Group</span>
          </div>
          <BladeTitle id="create-group-blade-title">Create Group</BladeTitle>
          <BladeDescription>
            Set up a shared expense group with its default currency and icon.
          </BladeDescription>
        </BladeHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <BladeBody className="space-y-5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface p-3.5">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-border"
                  style={{ backgroundColor: iconColor }}
                >
                  <GroupIcon name={iconKey} className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Group icon</p>
                  <p className="text-xs text-muted-foreground">Assigned randomly or pick below</p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setIconKey(getRandomGroupIconKey())
                  setIconColor(getRandomGroupIconColor())
                }}
                disabled={loading}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shuffle</span>
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-group-name">
                Group name{' '}
                <span aria-hidden="true" className="text-destructive">
                  *
                </span>
              </Label>
              <Input
                id="create-group-name"
                name="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (nameError) setNameError(null)
                }}
                placeholder="e.g., Goa Weekend, Flat 4B, Office Lunches"
                required
                disabled={loading}
                maxLength={100}
                autoFocus
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? 'create-group-name-error' : undefined}
              />
              {nameError && (
                <p id="create-group-name-error" className="text-xs text-destructive" role="alert">
                  {nameError}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-group-currency">Currency</Label>
              <Select value={currency} onValueChange={setCurrency} disabled={loading}>
                <SelectTrigger id="create-group-currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GROUP_CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-group-description">Description</Label>
              <Textarea
                id="create-group-description"
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note about what this group tracks"
                disabled={loading}
                maxLength={500}
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label>Icon</Label>
              <div className="grid grid-cols-8 gap-1.5">
                {GROUP_ICON_KEYS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={`Select ${item.label} icon`}
                    aria-pressed={iconKey === item.key}
                    onClick={() => setIconKey(item.key)}
                    className={cn(
                      'flex h-9 items-center justify-center rounded-lg border transition-colors',
                      iconKey === item.key
                        ? 'border-foreground bg-surface-raised text-foreground'
                        : 'border-border/70 bg-transparent text-muted-foreground hover:bg-surface-raised/60 hover:text-foreground'
                    )}
                  >
                    <GroupIcon name={item.key} className="h-4 w-4 text-current" />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>Icon color</Label>
              <div className="flex flex-wrap gap-2">
                {GROUP_ICON_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Select icon color ${color}`}
                    aria-pressed={iconColor === color}
                    onClick={() => setIconColor(color)}
                    className={cn(
                      'h-8 w-8 rounded-lg border border-border/60 transition-[opacity,box-shadow] duration-150',
                      iconColor === color
                        ? 'ring-2 ring-foreground ring-offset-2 ring-offset-card'
                        : 'opacity-85 hover:opacity-100'
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </BladeBody>

          <BladeFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !name.trim()}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? 'Creating...' : 'Create group'}
            </Button>
          </BladeFooter>
        </form>
      </BladeContent>
    </Blade>
  )
}
