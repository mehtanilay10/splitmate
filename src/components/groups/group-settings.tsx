'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
import { GroupIcon } from '@/components/group-icon'
import {
  DEFAULT_GROUP_CURRENCY,
  DEFAULT_GROUP_ICON,
  DEFAULT_GROUP_ICON_COLOR,
  GROUP_CURRENCIES,
  GROUP_ICON_COLORS,
  GROUP_ICON_KEYS,
  getRandomGroupIconColor,
  getRandomGroupIconKey,
} from '@/lib/group-icons'
import { Settings, Calculator, Trash2, Save, AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

interface GroupSettingsProps {
  groupId: string
  groupName: string
  groupDescription?: string | null
  groupCurrency?: string
  groupIconEmoji?: string
  groupIconColor?: string
  simplifyDebts: boolean
  isAdmin: boolean
  canDelete?: boolean
  onSettingsChange?: () => void
}

export function GroupSettings({
  groupId,
  groupName,
  groupDescription,
  groupCurrency = DEFAULT_GROUP_CURRENCY,
  groupIconEmoji = DEFAULT_GROUP_ICON,
  groupIconColor = DEFAULT_GROUP_ICON_COLOR,
  simplifyDebts,
  isAdmin,
  canDelete = false,
  onSettingsChange,
}: GroupSettingsProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isSavingInfo, setIsSavingInfo] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [currentSimplifyDebts, setCurrentSimplifyDebts] = useState(simplifyDebts)
  const [name, setName] = useState(groupName)
  const [description, setDescription] = useState(groupDescription || '')
  const [currency, setCurrency] = useState(groupCurrency)
  const [iconKey, setIconKey] = useState(groupIconEmoji)
  const [iconColor, setIconColor] = useState(groupIconColor)
  const router = useRouter()
  const { toast } = useToast()

  const handleSimplifyDebtsChange = async (enabled: boolean) => {
    if (!isAdmin) return

    setIsLoading(true)
    try {
      const response = await fetch(`/api/groups/${groupId}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simplifyDebts: enabled }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update settings')
      }

      setCurrentSimplifyDebts(enabled)
      onSettingsChange?.()
      router.refresh()

      toast({
        title: 'Settings updated',
        description: `Debt simplification has been ${enabled ? 'enabled' : 'disabled'} for ${name}`,
      })
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update settings',
        variant: 'destructive',
      })
      setCurrentSimplifyDebts(currentSimplifyDebts)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin || !name.trim()) return

    setIsSavingInfo(true)
    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          currency,
          iconEmoji: iconKey,
          iconColor,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update group')
      }

      toast({
        title: 'Group updated',
        description: 'Group details, currency, and icon have been saved.',
      })
      onSettingsChange?.()
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update group',
        variant: 'destructive',
      })
    } finally {
      setIsSavingInfo(false)
    }
  }

  const handleDeleteGroup = async () => {
    if (!canDelete) return

    setIsDeleting(true)
    try {
      const response = await fetch(`/api/groups/${groupId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete group')
      }

      toast({
        title: 'Group deleted',
        description: `"${groupName}" has been permanently deleted.`,
      })
      router.push('/groups')
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to delete group',
        variant: 'destructive',
      })
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <Card>
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings className="h-4 w-4 text-foreground" aria-hidden="true" />
          <span>Group Settings</span>
        </CardTitle>
        <CardDescription>
          Manage group currency, icon, name, description, and debt clearing rules
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 pt-6">
        {isAdmin && (
          <form onSubmit={handleSaveDetails} className="space-y-5 border-b border-border/70 pb-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-group-name">Group name</Label>
                <Input
                  id="edit-group-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  required
                  disabled={isSavingInfo}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-group-currency">Group currency</Label>
                <Select value={currency} onValueChange={setCurrency} disabled={isSavingInfo}>
                  <SelectTrigger id="edit-group-currency">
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
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-group-desc">Description</Label>
              <Textarea
                id="edit-group-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={500}
                rows={2}
                placeholder="Optional group description"
                disabled={isSavingInfo}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-surface p-4">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-border"
                  style={{ backgroundColor: iconColor }}
                >
                  <GroupIcon name={iconKey} className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">Group icon</p>
                  <p className="text-xs text-muted-foreground">
                    Monochrome outline icon shown across the group
                  </p>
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
                disabled={isSavingInfo}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Randomize</span>
              </Button>
            </div>

            <div className="space-y-2">
              <Label>Select icon</Label>
              <div className="grid grid-cols-8 gap-2">
                {GROUP_ICON_KEYS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-label={`Select ${item.label} icon`}
                    aria-pressed={iconKey === item.key}
                    onClick={() => setIconKey(item.key)}
                    disabled={isSavingInfo}
                    className={cn(
                      'flex h-10 items-center justify-center rounded-lg border transition-colors',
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
                    disabled={isSavingInfo}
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

            <Button type="submit" size="sm" disabled={isSavingInfo || !name.trim()}>
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{isSavingInfo ? 'Saving...' : 'Save Group Settings'}</span>
            </Button>
          </form>
        )}

        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Calculator className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <Label
                htmlFor="simplify-debts"
                className={`text-sm font-medium ${!isAdmin ? 'text-muted-foreground' : ''}`}
              >
                Simplify Debts
              </Label>
              <p className="text-xs text-muted-foreground">
                {currentSimplifyDebts
                  ? 'Minimize the number of transactions by calculating optimal transfers'
                  : 'Show all individual debts between members without simplification'}
              </p>
            </div>
          </div>
          <Switch
            id="simplify-debts"
            checked={currentSimplifyDebts}
            onCheckedChange={handleSimplifyDebtsChange}
            disabled={!isAdmin || isLoading}
          />
        </div>

        {!isAdmin && (
          <div className="rounded-lg bg-surface p-3">
            <p className="text-xs text-muted-foreground">
              Currency is set to <span className="font-mono font-medium">{groupCurrency}</span>.
              Only group owners or admins can change these settings.
            </p>
          </div>
        )}

        {canDelete && (
          <div className="flex flex-col justify-between gap-3 border-t border-border/70 pt-5 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-medium text-destructive">Danger Zone</p>
              <p className="text-xs text-muted-foreground">
                Permanently delete this group and all of its expenses and settlements.
              </p>
            </div>
            <Blade open={deleteOpen} onOpenChange={setDeleteOpen}>
              <BladeTrigger asChild>
                <Button variant="destructive" size="sm" disabled={isDeleting}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Delete Group</span>
                </Button>
              </BladeTrigger>
              <BladeContent size="sm" aria-labelledby="delete-group-blade-title">
                <BladeHeader>
                  <div className="flex items-center gap-2 text-xs font-medium text-destructive">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Danger Zone</span>
                  </div>
                  <BladeTitle id="delete-group-blade-title">
                    Delete &ldquo;{groupName}&rdquo;?
                  </BladeTitle>
                  <BladeDescription>
                    Permanent removal of this group and all financial history.
                  </BladeDescription>
                </BladeHeader>

                <BladeBody>
                  <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-muted-foreground">
                    This action cannot be undone. All expenses, settlements, offline members, and
                    invite links in this group will be permanently deleted.
                  </div>
                </BladeBody>

                <BladeFooter>
                  <Button
                    type="button"
                    variant="outline"
                    autoFocus
                    onClick={() => setDeleteOpen(false)}
                    disabled={isDeleting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleDeleteGroup}
                    disabled={isDeleting}
                  >
                    {isDeleting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    {isDeleting ? 'Deleting...' : 'Delete Group'}
                  </Button>
                </BladeFooter>
              </BladeContent>
            </Blade>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
