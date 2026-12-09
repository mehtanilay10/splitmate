'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useTheme } from 'next-themes'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { User, Palette, LogOut, ShieldCheck, Save, Moon, Sun, Download, Trash2 } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { LocalDate } from '@/components/ui/local-date'
import { PushNotificationToggle } from '@/components/settings/push-notification-toggle'

interface SettingsClientProps {
  user: {
    id: string
    name: string | null
    email: string
    image: string | null
    upiId?: string | null
    createdAt: string
    groupCount: number
  }
}

export function SettingsClient({ user }: SettingsClientProps) {
  const [name, setName] = useState(user.name || '')
  const [upiId, setUpiId] = useState(user.upiId || '')
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [mounted, setMounted] = useState(false)
  const { theme, setTheme } = useTheme()
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => {
    setMounted(true)
  }, [])

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setSaving(true)
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          upiId: upiId.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to update profile')

      toast({
        title: 'Profile updated',
        description: 'Your display name and UPI ID have been saved.',
      })
      router.refresh()
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update profile',
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      const res = await fetch('/api/user/profile')
      if (!res.ok) throw new Error('Export failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'splitmate-data-export.json'
      a.click()
      URL.revokeObjectURL(url)
      toast({ title: 'Data exported', description: 'Your data has been downloaded as JSON.' })
    } catch {
      toast({ title: 'Error', description: 'Failed to export data.', variant: 'destructive' })
    } finally {
      setExporting(false)
    }
  }

  const handleDeleteAccount = async () => {
    setDeleting(true)
    try {
      const res = await fetch('/api/user/profile', { method: 'DELETE' })
      if (!res.ok) throw new Error('Deletion failed')
      await signOut({ callbackUrl: '/' })
    } catch {
      toast({
        title: 'Error',
        description: 'Failed to delete account. Please try again.',
        variant: 'destructive',
      })
      setDeleting(false)
    }
  }

  const initials = (user.name || user.email || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">Settings</h1>

      {/* User Profile */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-4 w-4 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
            <span>Profile</span>
          </CardTitle>
          <CardDescription>Displayed to members in shared groups</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar className="h-14 w-14">
              <AvatarImage src={user.image || undefined} alt={user.name || ''} />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">
                {user.name || 'SplitMate User'}
              </p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="display-name">Display name</Label>
                <Input
                  id="display-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={100}
                  required
                  disabled={saving}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="upi-id">UPI ID (optional, for INR settlements)</Label>
                <Input
                  id="upi-id"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourname@okaxis"
                  maxLength={128}
                  disabled={saving}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Adding a UPI ID enables one-tap Pay via UPI links when settling INR balances with you.
            </p>
            <Button type="submit" size="sm" disabled={saving || !name.trim()}>
              <Save className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {saving ? 'Saving...' : 'Save profile'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Account Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Account information</span>
          </CardTitle>
          <CardDescription>Authentication and membership details</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 py-2">
            <span className="text-muted-foreground">Email address</span>
            <span className="truncate font-medium text-foreground">{user.email}</span>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-border/60 py-2">
            <span className="text-muted-foreground">Sign-in method</span>
            <Badge variant="secondary">Google OAuth</Badge>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-border/60 py-2">
            <span className="text-muted-foreground">Member since</span>
            <span className="num font-mono text-xs font-medium text-foreground">
              <LocalDate date={user.createdAt} />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 py-2">
            <span className="text-muted-foreground">Groups joined</span>
            <span className="num font-mono font-medium text-foreground">{user.groupCount}</span>
          </div>
        </CardContent>
      </Card>

      {/* Theme Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Palette
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Appearance</span>
          </CardTitle>
          <CardDescription>Choose your preferred interface theme</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Theme</p>
              <p className="text-xs text-muted-foreground">
                Dark mode is enabled by default across SplitMate
              </p>
            </div>
            {mounted && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={theme === 'dark' ? 'default' : 'outline'}
                  onClick={() => setTheme('dark')}
                >
                  <Moon className="mr-1.5 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  Dark
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={theme === 'light' ? 'default' : 'outline'}
                  onClick={() => setTheme('light')}
                >
                  <Sun className="mr-1.5 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  Light
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Data & Privacy */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Download
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Data and privacy</span>
          </CardTitle>
          <CardDescription>Export your data or permanently delete your account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PushNotificationToggle />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <div>
              <p className="text-sm font-medium">Export your data</p>
              <p className="text-xs text-muted-foreground">
                Download a JSON file with your profile, groups, expenses, settlements, and comments.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={exporting}>
              <Download className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              {exporting ? 'Exporting...' : 'Export data'}
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/70 pt-4">
            <div>
              <p className="text-sm font-medium text-destructive">Delete account</p>
              <p className="text-xs text-muted-foreground">
                Permanently removes your sign-in and personal data. Your name is anonymized in
                shared groups so balances stay accurate.
              </p>
            </div>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="destructive" size="sm" disabled={deleting}>
                  <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  {deleting ? 'Deleting...' : 'Delete account'}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete your account?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently delete your account and sign you out. Your personal data
                    is removed and your name is anonymized in shared groups. This cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleDeleteAccount}>
                    Delete account
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </CardContent>
      </Card>

      {/* Session / Logout */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogOut
              className="h-4 w-4 text-muted-foreground"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Session</span>
          </CardTitle>
          <CardDescription>Sign out of your current SplitMate session</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="destructive" onClick={() => signOut({ callbackUrl: '/' })}>
            <LogOut className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
