import { Button, Flexbox, Modal, Text, TextArea } from '@lobehub/ui'
import { ImagePlus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import type { WorkshopReplicateOptions } from '../../../shared/workshop'

const MAX_IMAGES = 4
const MAX_EDGE = 1280
const JPEG_QUALITY = 0.82

export interface ReplicateScriptModalValues {
  improvementNotes: string
  referenceImages: string[]
  includeCover: boolean
}

interface ReplicateScriptModalProps {
  open: boolean
  mode: 'replicate' | 'regenerate'
  confirmLoading?: boolean
  hasCover?: boolean
  onCancel: () => void
  onConfirm: (values: ReplicateScriptModalValues) => void | Promise<void>
}

async function fileToCompressedDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法处理图片')
    ctx.drawImage(bitmap, 0, 0, width, height)
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY)
  } finally {
    bitmap.close()
  }
}

export function ReplicateScriptModal({
  open,
  mode,
  confirmLoading = false,
  hasCover = false,
  onCancel,
  onConfirm,
}: ReplicateScriptModalProps) {
  const inputId = useId()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [notes, setNotes] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [includeCover, setIncludeCover] = useState(true)
  const [reading, setReading] = useState(false)

  useEffect(() => {
    if (!open) return
    setNotes('')
    setImages([])
    setIncludeCover(true)
    setReading(false)
  }, [open])

  const title = mode === 'regenerate' ? '重新生成脚本' : '复刻脚本'
  const okText = mode === 'regenerate' ? '开始重新生成' : '开始复刻'

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    const room = MAX_IMAGES - images.length
    if (room <= 0) return
    const picked = Array.from(files)
      .filter((file) => file.type.startsWith('image/'))
      .slice(0, room)
    if (picked.length === 0) return
    setReading(true)
    try {
      const next: string[] = []
      for (const file of picked) {
        next.push(await fileToCompressedDataUrl(file))
      }
      setImages((current) => [...current, ...next].slice(0, MAX_IMAGES))
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <Modal
      confirmLoading={confirmLoading || reading}
      destroyOnHidden
      okText={okText}
      open={open}
      title={title}
      width={560}
      onCancel={onCancel}
      onOk={() => {
        const values: ReplicateScriptModalValues = {
          improvementNotes: notes.trim(),
          referenceImages: images,
          includeCover: hasCover ? includeCover : false,
        }
        void onConfirm(values)
      }}
    >
      <div className="modal-form">
        <Text type="secondary">
          可选：写明想怎么改（换商品、改属性、换受众等），并上传参考图。需要视觉模型才能真正看图。
        </Text>

        <label className="modal-field">
          <span>改进提议</span>
          <TextArea
            placeholder={
              '例如：原片卖实木凳，改成卖折叠椅；强调便携、承重 120kg、客厅/露营两用；语气更口语，少硬广。'
            }
            rows={5}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value)
            }}
          />
        </label>

        <div className="modal-field">
          <span>参考图（最多 {MAX_IMAGES} 张）</span>
          <Flexbox gap={8}>
            <Flexbox gap={8} horizontal wrap="wrap" style={{ alignItems: 'center' }}>
              {images.map((src, index) => (
                <div className="replicate-ref-thumb" key={`${String(index)}-${src.slice(-24)}`}>
                  <img alt={`参考图 ${String(index + 1)}`} src={src} />
                  <button
                    aria-label="移除图片"
                    className="replicate-ref-remove"
                    type="button"
                    onClick={() => {
                      setImages((current) => current.filter((_, i) => i !== index))
                    }}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {images.length < MAX_IMAGES ? (
                <Button
                  icon={ImagePlus}
                  loading={reading}
                  type="default"
                  onClick={() => {
                    fileRef.current?.click()
                  }}
                >
                  添加图片
                </Button>
              ) : null}
            </Flexbox>
            <input
              accept="image/png,image/jpeg,image/webp,image/gif"
              hidden
              id={inputId}
              multiple
              ref={fileRef}
              type="file"
              onChange={(event) => {
                void addFiles(event.target.files)
              }}
            />
            <Text type="secondary">可上传新品外观、材质细节、包装等，便于模型改写卖点与画面提示。</Text>
          </Flexbox>
        </div>

        {hasCover ? (
          <label className="modal-field modal-field-inline">
            <span>附带样本封面给模型看</span>
            <input
              checked={includeCover}
              type="checkbox"
              onChange={(event) => {
                setIncludeCover(event.target.checked)
              }}
            />
          </label>
        ) : null}
      </div>
    </Modal>
  )
}

export function toWorkshopReplicateOptions(
  values: ReplicateScriptModalValues,
  force = true,
): WorkshopReplicateOptions {
  return {
    force,
    improvementNotes: values.improvementNotes || undefined,
    referenceImages: values.referenceImages.length > 0 ? values.referenceImages : undefined,
    includeCover: values.includeCover,
  }
}
