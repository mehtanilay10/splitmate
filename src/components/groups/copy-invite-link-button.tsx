'use client'

import { useState } from 'react'
import { Button, ButtonProps } from '@/components/ui/button'
import { Copy, Check } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'

interface CopyInviteLinkButtonProps extends ButtonProps {
  inviteLink: string
}

export function CopyInviteLinkButton({
  inviteLink,
  variant = 'default',
  ...props
}: CopyInviteLinkButtonProps) {
  const [copied, setCopied] = useState(false)
  const { toast } = useToast()

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink)
      setCopied(true)
      toast({
        title: 'Invite link copied',
        description: 'Ready to paste and share',
      })
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast({
        title: 'Unable to copy',
        description: 'Clipboard access failed',
        variant: 'destructive',
      })
    }
  }

  return (
    <Button variant={variant} onClick={handleCopy} disabled={copied} {...props}>
      {copied ? (
        <>
          <Check className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Copy invite link
        </>
      )}
    </Button>
  )
}
