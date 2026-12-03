import {
  Alert,
  Button,
  Flexbox,
  Input,
  InputNumber,
  Progress,
  Select,
  Switch,
  Tag,
  Text,
  toast,
} from '@lobehub/ui'
import { Download, RefreshCw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import type {
  NetworkProxySettings,
  ProxyProtocol,
  WhisperDepKey,
  WhisperDepsStatus,
} from '../../../shared/network'
import { NetworkProxyChangedEvent } from '../../../shared/network'

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return '操作失败'
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  if (bytes < 1024) return `${String(bytes)} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function notifyProxyChanged(): void {
  window.dispatchEvent(new Event(NetworkProxyChangedEvent))
}

function platformLabel(platform: string | undefined): string {
  if (platform === 'win32') return 'Windows'
  if (platform === 'darwin') return 'macOS'
  if (platform === 'linux') return 'Linux'
  return platform || '未知'
}

export function NetworkPanel() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [proxy, setProxy] = useState<NetworkProxySettings | null>(null)
  const [enabled, setEnabled] = useState(false)
  const [protocol, setProtocol] = useState<ProxyProtocol>('http')
  const [host, setHost] = useState('127.0.0.1')
  const [port, setPort] = useState<number>(7890)
  const [deps, setDeps] = useState<WhisperDepsStatus | null>(null)
  const [depsError, setDepsError] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [progressMessage, setProgressMessage] = useState<string | null>(null)
  const [progressPercent, setProgressPercent] = useState<number | undefined>(undefined)

  const refreshDeps = useCallback(async () => {
    try {
      if (!window.studio?.network?.getDepsStatus) {
        throw new Error('依赖接口未注入，请完全退出并重新启动应用后再试')
      }
      const next = await window.studio.network.getDepsStatus()
      setDeps(next)
      setDepsError(null)
    } catch (error) {
      setDepsError(errorMessage(error))
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        if (!window.studio?.network?.getProxy) {
          throw new Error('网络接口未注入，请完全退出并重新启动应用后再试')
        }
        const next = await window.studio.network.getProxy()
        if (!active) return
        setProxy(next)
        setEnabled(next.enabled)
        setProtocol(next.protocol)
        setHost(next.host)
        setPort(next.port)
      } catch (error) {
        toast.error({ title: '读取代理配置失败', description: errorMessage(error) })
      } finally {
        if (active) setLoading(false)
      }
    })()
    void refreshDeps()
    return () => {
      active = false
    }
  }, [refreshDeps])

  useEffect(() => {
    if (!window.studio?.network?.onDepsProgress) return
    return window.studio.network.onDepsProgress((event) => {
      setProgressMessage(event.message)
      setProgressPercent(event.percent)
    })
  }, [])

  const depsBusy = busyKey !== null

  async function saveProxy(): Promise<void> {
    setSaving(true)
    try {
      const next = await window.studio.network.updateProxy({
        enabled,
        protocol,
        host: host.trim(),
        port,
      })
      setProxy(next)
      notifyProxyChanged()
      toast.success({
        title: next.enabled ? '代理已启用' : '代理已关闭',
        description: next.enabled
          ? `${next.protocol}://${next.host}:${String(next.port)}`
          : '下载将直连网络',
      })
    } catch (error) {
      toast.error({ title: '保存代理失败', description: errorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  async function runInstall(key?: WhisperDepKey, force = false): Promise<void> {
    setBusyKey(key ?? 'all')
    setProgressMessage(force ? '正在重新下载…' : '准备下载…')
    setProgressPercent(0)
    try {
      const next = await window.studio.network.installDeps(
        key || force ? { key, force } : undefined,
      )
      setDeps(next)
      setDepsError(null)
      toast.success({
        title: force ? '已重新下载' : next.ready ? '依赖已就绪' : '下载完成',
        description: next.ready
          ? 'Win/Mac 均可继续拆解视频'
          : '部分依赖仍不可用，请查看下方状态',
      })
    } catch (error) {
      toast.error({
        title: force ? '重新下载失败' : '依赖下载失败',
        description: errorMessage(error),
      })
      await refreshDeps()
    } finally {
      setBusyKey(null)
      setProgressMessage(null)
      setProgressPercent(undefined)
    }
  }

  async function runRemove(key: WhisperDepKey, label: string): Promise<void> {
    setBusyKey(`remove:${key}`)
    try {
      const next = await window.studio.network.removeDep(key)
      setDeps(next)
      setDepsError(null)
      toast.success({ title: `已删除 ${label}`, description: '需要时可再点重新下载' })
    } catch (error) {
      toast.error({ title: '删除失败', description: errorMessage(error) })
      await refreshDeps()
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <div className="settings-body">
      <div className="page-stack">
        <section className="cleanup-section">
          <div className="cleanup-section-head">
            <div>
              <Flexbox gap={8} horizontal style={{ alignItems: 'center' }}>
                <Text weight={600}>网络代理</Text>
                {proxy?.enabled ? <Tag color="success">已启用</Tag> : <Tag>未启用</Tag>}
              </Flexbox>
              <Text as="div" type="secondary">
                用于 Hugging Face / GitHub 等依赖下载。常见本机端口：Clash 7890、V2Ray 10809。
              </Text>
            </div>
          </div>

          {loading ? (
            <Text type="secondary">正在读取配置…</Text>
          ) : (
            <>
              <div className="network-proxy-fields">
                <label className="network-proxy-field">
                  <span className="network-proxy-field__label">启用代理</span>
                  <Switch checked={enabled} onChange={(checked) => setEnabled(checked)} />
                </label>
                <label className="network-proxy-field">
                  <span className="network-proxy-field__label">协议</span>
                  <Select
                    options={[
                      { label: 'HTTP', value: 'http' },
                      { label: 'HTTPS', value: 'https' },
                      { label: 'SOCKS5', value: 'socks5' },
                    ]}
                    style={{ width: 160 }}
                    value={protocol}
                    onChange={(value) => setProtocol(value as ProxyProtocol)}
                  />
                </label>
                <label className="network-proxy-field">
                  <span className="network-proxy-field__label">主机</span>
                  <Input
                    placeholder="127.0.0.1"
                    style={{ maxWidth: 280 }}
                    value={host}
                    onChange={(event) => setHost(event.target.value)}
                  />
                </label>
                <label className="network-proxy-field">
                  <span className="network-proxy-field__label">端口</span>
                  <InputNumber
                    max={65535}
                    min={1}
                    step={1}
                    style={{ width: 160 }}
                    value={port}
                    onChange={(value) => setPort(typeof value === 'number' ? value : 7890)}
                  />
                </label>
              </div>
              <div className="cleanup-actions">
                <Button
                  loading={saving}
                  type="primary"
                  onClick={() => {
                    void saveProxy()
                  }}
                >
                  保存代理
                </Button>
              </div>
            </>
          )}
        </section>

        <section className="cleanup-section">
          <div className="cleanup-section-head">
            <div>
              <Flexbox gap={8} horizontal style={{ alignItems: 'center' }}>
                <Text weight={600}>拆解依赖</Text>
                {deps ? (
                  <Tag color={deps.ready ? 'success' : 'warning'}>
                    {deps.ready ? '已就绪' : '未就绪'}
                  </Tag>
                ) : (
                  <Tag>检测中</Tag>
                )}
              </Flexbox>
              <Text as="div" type="secondary">
                Win / Mac 通用。FFmpeg 随安装包提供；Whisper 引擎与模型可删除后重下。
              </Text>
            </div>
          </div>

          <div className="cleanup-actions">
            <Button
              disabled={depsBusy}
              icon={RefreshCw}
              type="default"
              onClick={() => {
                void refreshDeps()
              }}
            >
              重新检测
            </Button>
            <Button
              disabled={depsBusy && busyKey !== 'all'}
              icon={Download}
              loading={busyKey === 'all'}
              type="primary"
              onClick={() => {
                void runInstall(undefined, false)
              }}
            >
              下载缺失依赖
            </Button>
          </div>

          {depsError ? <Alert description={depsError} title="无法检测依赖" type="error" /> : null}

          {depsBusy && busyKey !== null && !busyKey.startsWith('remove:') ? (
            <div className="network-deps-progress">
              <Text type="secondary">{progressMessage ?? '下载中…'}</Text>
              <Progress percent={progressPercent ?? 0} />
            </div>
          ) : null}

          <Text type="secondary">
            {platformLabel(deps?.platform)}
            {deps?.whisperRoot ? ` · ${deps.whisperRoot}` : ''}
          </Text>

          <div className="network-deps-list">
            {deps?.items.map((item) => (
              <div key={item.key} className="network-deps-item">
                <div className="network-deps-item__main">
                  <Flexbox gap={8} horizontal style={{ alignItems: 'center' }}>
                    <Text weight={600}>{item.label}</Text>
                    <Tag color={item.ready ? 'success' : 'warning'}>
                      {item.ready ? '已就绪' : '缺失'}
                    </Tag>
                  </Flexbox>
                  <Text as="div" type="secondary">
                    {item.detail}
                    {item.bytes > 0 ? ` · ${formatBytes(item.bytes)}` : ''}
                  </Text>
                </div>
                {item.canDelete || item.canInstall ? (
                  <div className="network-deps-item__actions">
                    {item.canDelete ? (
                      <Button
                        danger
                        disabled={depsBusy}
                        icon={Trash2}
                        loading={busyKey === `remove:${item.key}`}
                        size="small"
                        type="text"
                        onClick={() => {
                          void runRemove(item.key, item.label)
                        }}
                      >
                        删除
                      </Button>
                    ) : null}
                    {item.canInstall ? (
                      <Button
                        disabled={depsBusy && busyKey !== item.key}
                        icon={Download}
                        loading={busyKey === item.key}
                        size="small"
                        type={item.ready ? 'default' : 'primary'}
                        onClick={() => {
                          void runInstall(item.key, item.ready)
                        }}
                      >
                        {item.ready ? '重新下载' : '下载'}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
