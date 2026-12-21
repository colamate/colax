/**
 * @name AiProductsDialog.tsx
 * @description AI 产品占位弹窗：能力上线前只做敬请期待展示。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type { ReactElement } from 'react'

import { Bot } from 'lucide-react'

import { Avatar, AvatarFallback } from '@widget/ui/avatar'
import { Badge } from '@widget/ui/badge'
import { Card, CardContent } from '@widget/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@widget/ui/dialog'
import { AI_PRODUCTS } from '@pages/sessions/lib/ui-text'
import styles from '@pages/sessions/components/dialogs/AiProductsDialog.module.css'

/** AI 产品占位弹窗：能力上线前只做敬请期待展示。 */
export function AiProductsDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="wgt-AiProductsDialog">
        <DialogHeader>
          <DialogTitle>AI 产品</DialogTitle>
          <DialogDescription>这些入口正在规划中，当前版本先专注对话体验。</DialogDescription>
        </DialogHeader>
        <div className={styles.stack}>
          {AI_PRODUCTS.map((item) => (
            <Card key={item.name}>
              <CardContent className={styles.cardBody}>
                <Avatar>
                  <AvatarFallback>
                    <Bot />
                  </AvatarFallback>
                </Avatar>
                <div className={styles.text}>
                  <div className={styles.name}>{item.name}</div>
                  <div className={styles.description}>{item.description}</div>
                </div>
                <Badge variant="outline">敬请期待</Badge>
              </CardContent>
            </Card>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
