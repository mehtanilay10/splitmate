'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { UserPlus } from 'lucide-react'
import AddOfflineUserDialog from './AddOfflineUserDialog'

export default function AddOfflineUserButton({
  groupId,
  onAdded,
}: {
  groupId: string
  onAdded?: () => void
}) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />
        Add Offline Member
      </Button>
      {open && (
        <AddOfflineUserDialog
          groupId={groupId}
          onAdded={() => {
            setOpen(false)
            window.dispatchEvent(new CustomEvent('offline-users-updated', { detail: { groupId } }))
            router.refresh()
            onAdded?.()
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
