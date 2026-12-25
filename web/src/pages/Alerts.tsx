import {
  ActionIcon, Alert, Badge, Button, Card, Group, Modal, MultiSelect, NumberInput, PasswordInput, Select, Stack, Switch, Table, Text, TextInput, Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api, errText, useDevices } from '../api';

interface Channel {
  id: number;
  name: string;
  kind: string;
  config: Record<string, string>;
  enabled: boolean;
}
type Match = Record<string, string | number | boolean | number[] | undefined>;
interface Rule {
  id: number;
  name: string;
  enabled: boolean;
  on: string;
  match: Match;
  channels: number[];
  cooldown_s: number;
}
interface AlertRow {
  id: number;
  ts_ms: number;
  rule_name: string;
  message: string;
  delivered: number;
  failed: number;
  error?: string;
}

const ok = (message: string) => notifications.show({ message, color: 'teal' });
const bad = (e: unknown) => notifications.show({ message: errText(e), color: 'red' });

const KINDS: Record<string, { label: string; fields: [string, string, string?][] }> = {
  ntfy: { label: 'Phone (ntfy)', fields: [['url', 'Topic address', 'https://ntfy.sh/my-secret-topic'], ['token', 'Access token (optional)']] },
  telegram: { label: 'Telegram', fields: [['bot_token', 'Bot token'], ['chat_id', 'Chat id']] },
  email: {
    label: 'Email',
    fields: [['host', 'Mail server', 'smtp.example.com'], ['port', 'Port', '587'], ['username', 'User name'], ['password', 'Password'], ['from', 'From'], ['to', 'To (comma separated)']],
  },
  http: { label: 'Webhook', fields: [['url', 'Address', 'https://'], ['secret', 'Signing secret (optional)']] },
};
const SECRET = ['bot_token', 'password', 'token', 'secret'];

const EVENTS: Record<string, string> = {
  detection: 'A person or vehicle is seen',
  device_offline: 'A camera stops answering',
  device_online: 'A camera is back',
  device_health: 'A camera is too hot or overloaded',
  server_disk: 'The server disk is filling up',
};
const METRICS: Record<string, string> = {
  temp_c: 'Temperature (°C)', cpu_pct: 'CPU load (%)', npu_load_pct: 'NPU load (%)', mem_avail_kb: 'Free memory (kB)', cma_pct: 'Media memory used (%)',
};

export function AlertsPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [error, setError] = useState('');
  const [rule, setRule] = useState<Rule | null>(null);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [gone, setGone] = useState<{ what: string; path: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, c, a] = await Promise.all([
        api<{ data: Rule[] }>('/api/v1/rules'),
        api<{ data: Channel[] }>('/api/v1/channels'),
        api<{ data: AlertRow[] }>('/api/v1/alerts?limit=50'),
      ]);
      setRules(r.data ?? []);
      setChannels(c.data ?? []);
      setAlerts(a.data ?? []);
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const toggle = (r: Rule, enabled: boolean) => {
    const { id, name, on, match, channels: ch, cooldown_s } = r;
    api(`/api/v1/rules/${id}`, { method: 'PUT', body: JSON.stringify({ name, enabled, on, match, channels: ch, cooldown_s }) }).then(load, bad);
  };

  return (
    <Stack>
      <Title order={3}>Alerts</Title>
      {error && <Alert color="red" title="Could not load the alerts">{error}</Alert>}

      <Card withBorder radius="md">
        <Group justify="space-between" mb="xs">
          <div>
            <Title order={5}>1. Where to send messages</Title>
            <Text size="sm" c="dimmed">A phone, a mailbox or another program.</Text>
          </div>
          <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setChannel({ id: 0, name: '', kind: 'ntfy', config: {}, enabled: true })}>Add</Button>
        </Group>
        {channels.length === 0 && !error && <Text size="sm" c="dimmed">Nothing yet. Add a channel first, then a rule.</Text>}
        <Table>
          <Table.Tbody>
            {channels.map((c) => (
              <Table.Tr key={c.id}>
                <Table.Td>
                  <Text size="sm" fw={600}>{c.name}</Text>
                  <Text size="xs" c="dimmed">{KINDS[c.kind]?.label ?? c.kind}{c.enabled ? '' : ' · off'}</Text>
                </Table.Td>
                <Table.Td>
                  <Group gap="xs" justify="flex-end" wrap="nowrap">
                    <Button size="xs" variant="light" onClick={() =>
                      api<{ ok: boolean; error?: string }>(`/api/v1/channels/${c.id}/test`, { method: 'POST' }).then((r) => (r.ok ? ok('Test message sent') : bad(new Error(r.error))), bad)}>
                      Send test
                    </Button>
                    <ActionIcon variant="subtle" aria-label={`Edit ${c.name}`} onClick={() => setChannel(c)}><IconPencil size={16} /></ActionIcon>
                    <ActionIcon variant="subtle" color="red" aria-label={`Delete ${c.name}`} onClick={() => setGone({ what: c.name, path: `/api/v1/channels/${c.id}` })}><IconTrash size={16} /></ActionIcon>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Card>

      <Card withBorder radius="md">
        <Group justify="space-between" mb="xs">
          <div>
            <Title order={5}>2. When to send them</Title>
            <Text size="sm" c="dimmed">Each rule sends one message per person, plate or camera, then waits.</Text>
          </div>
          <Button size="xs" leftSection={<IconPlus size={14} />} disabled={!channels.length}
            onClick={() => setRule({ id: 0, name: '', enabled: true, on: 'detection', match: {}, channels: channels.slice(0, 1).map((c) => c.id), cooldown_s: 300 })}>
            Add
          </Button>
        </Group>
        {rules.length === 0 && !error && <Text size="sm" c="dimmed">No rules yet.</Text>}
        <Table>
          <Table.Tbody>
            {rules.map((r) => (
              <Table.Tr key={r.id}>
                <Table.Td>
                  <Text size="sm" fw={600}>{r.name}</Text>
                  <Text size="xs" c="dimmed">{EVENTS[r.on] ?? r.on}{r.match.device ? ` · ${r.match.device}` : ''}{r.match.hours ? ` · ${r.match.hours}` : ''}</Text>
                </Table.Td>
                <Table.Td>
                  <Group gap="xs" justify="flex-end" wrap="nowrap">
                    <Switch aria-label={`${r.name} active`} checked={r.enabled} onChange={(e) => toggle(r, e.currentTarget.checked)} />
                    <ActionIcon variant="subtle" aria-label={`Edit ${r.name}`} onClick={() => setRule(r)}><IconPencil size={16} /></ActionIcon>
                    <ActionIcon variant="subtle" color="red" aria-label={`Delete ${r.name}`} onClick={() => setGone({ what: r.name, path: `/api/v1/rules/${r.id}` })}><IconTrash size={16} /></ActionIcon>
                  </Group>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Card>

      <Card withBorder radius="md">
        <Title order={5} mb="xs">History</Title>
        {alerts.length === 0 && !error && <Text size="sm" c="dimmed">No alert has been sent yet.</Text>}
        <Table.ScrollContainer minWidth={480}>
          <Table>
            <Table.Tbody>
              {alerts.map((a) => (
                <Table.Tr key={a.id}>
                  <Table.Td><Text size="sm">{dayjs(a.ts_ms).format('DD MMM, HH:mm')}</Text></Table.Td>
                  <Table.Td>
                    <Text size="sm" fw={600}>{a.rule_name}</Text>
                    <Text size="xs" c="dimmed">{a.message}</Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge variant="light" color={a.failed ? 'red' : 'teal'}>{a.failed ? 'not delivered' : 'delivered'}</Badge>
                    {a.error && <Text size="xs" c="red">{a.error}</Text>}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Card>

      {channel && <ChannelForm channel={channel} onClose={() => setChannel(null)} onSaved={() => (setChannel(null), load())} />}
      {rule && <RuleForm rule={rule} channels={channels} onClose={() => setRule(null)} onSaved={() => (setRule(null), load())} />}
      <Modal opened={!!gone} onClose={() => setGone(null)} title={`Delete ${gone?.what}?`} centered>
        <Group justify="flex-end">
          <Button variant="default" onClick={() => setGone(null)} data-autofocus>Cancel</Button>
          <Button color="red.8" onClick={() => api(gone!.path, { method: 'DELETE' }).then(() => (setGone(null), load()), bad)}>Delete</Button>
        </Group>
      </Modal>
    </Stack>
  );
}

function ChannelForm({ channel, onClose, onSaved }: { channel: Channel; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState(channel);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const config = Object.fromEntries(Object.entries(c.config).filter(([, v]) => v !== ''));
      const body = JSON.stringify({ name: c.name.trim(), ...(c.id ? {} : { kind: c.kind }), config, enabled: c.enabled });
      await api(c.id ? `/api/v1/channels/${c.id}` : '/api/v1/channels', { method: c.id ? 'PATCH' : 'POST', body });
      ok('Saved');
      onSaved();
    } catch (e) {
      bad(e);
    }
    setBusy(false);
  };
  return (
    <Modal opened onClose={onClose} title={c.id ? `Edit ${channel.name}` : 'New channel'}>
      <Stack>
        <TextInput label="Name" placeholder="My phone" value={c.name} onChange={(e) => setC({ ...c, name: e.currentTarget.value })} data-autofocus />
        <Select label="Kind" disabled={!!c.id} allowDeselect={false} value={c.kind} data={Object.entries(KINDS).map(([value, k]) => ({ value, label: k.label }))} onChange={(v) => v && setC({ ...c, kind: v, config: {} })} />
        {(KINDS[c.kind]?.fields ?? []).map(([key, label, placeholder]) => {
          const Input = SECRET.includes(key) ? PasswordInput : TextInput;
          return <Input key={c.kind + key} label={label} placeholder={placeholder} value={c.config[key] ?? ''} onChange={(e) => setC({ ...c, config: { ...c.config, [key]: e.currentTarget.value } })} />;
        })}
        {c.kind === 'email' && (
          <Select label="Encryption" allowDeselect={false} value={c.config.security ?? 'starttls'} data={[{ value: 'starttls', label: 'STARTTLS (port 587)' }, { value: 'tls', label: 'TLS (port 465)' }, { value: 'none', label: 'None' }]}
            onChange={(v) => v && setC({ ...c, config: { ...c.config, security: v } })} />
        )}
        <Switch label="Active" checked={c.enabled} onChange={(e) => setC({ ...c, enabled: e.currentTarget.checked })} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button loading={busy} disabled={!c.name.trim()} onClick={save}>Save</Button>
        </Group>
      </Stack>
    </Modal>
  );
}

function RuleForm({ rule, channels, onClose, onSaved }: { rule: Rule; channels: Channel[]; onClose: () => void; onSaved: () => void }) {
  const { devices } = useDevices();
  const [r, setR] = useState(rule);
  const [busy, setBusy] = useState(false);
  const m = r.match;
  const set = (patch: Match) => {
    const next = { ...m, ...patch };
    for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === null || next[k] === '') delete next[k];
    setR({ ...r, match: next });
  };
  const text = (k: string) => (m[k] as string | undefined) ?? null;
  const save = async () => {
    setBusy(true);
    try {
      const { id, name, enabled, on, match, channels: ch, cooldown_s } = r;
      const body = JSON.stringify({ name: name.trim(), enabled, on, match, channels: ch, cooldown_s });
      await api(id ? `/api/v1/rules/${id}` : '/api/v1/rules', { method: id ? 'PUT' : 'POST', body });
      ok('Saved');
      onSaved();
    } catch (e) {
      bad(e);
    }
    setBusy(false);
  };
  const values = r.on === 'device_health' || r.on === 'server_disk';
  return (
    <Modal opened onClose={onClose} title={rule.id ? `Edit ${rule.name}` : 'New rule'}>
      <Stack>
        <TextInput label="Name" placeholder="Unknown visitor at night" value={r.name} onChange={(e) => setR({ ...r, name: e.currentTarget.value })} data-autofocus />
        <Select label="Send a message when" allowDeselect={false} value={r.on} data={Object.entries(EVENTS).map(([value, label]) => ({ value, label }))}
          onChange={(v) => v && setR({ ...r, on: v, match: v === 'device_health' ? { metric: 'temp_c', op: '>', value: 80 } : v === 'server_disk' ? { op: '<', value: 10 } : {} })} />
        {r.on === 'detection' && (
          <>
            <Select label="Who or what" clearable placeholder="People and vehicles" value={text('type')} data={[{ value: 'face', label: 'People' }, { value: 'vehicle', label: 'Vehicles' }]}
              onChange={(v) => set({ type: v ?? undefined, face: undefined, watchlist: undefined, plate_pattern: undefined, plate_read: undefined, min_quality: undefined })} />
            {m.type === 'face' && <Select label="Only" clearable placeholder="Everybody" value={text('face')} data={[{ value: 'unknown', label: 'People without a name' }, { value: 'named', label: 'People I have named' }]} onChange={(v) => set({ face: v ?? undefined })} />}
            {m.type === 'vehicle' && (
              <>
                <Select label="Only" clearable placeholder="All vehicles" value={text('watchlist')} data={[{ value: 'block', label: 'On my block list' }, { value: 'allow', label: 'On my allow list' }]} onChange={(v) => set({ watchlist: v ?? undefined })} />
                <TextInput label="Plate" description="* stands for any characters" placeholder="MH12*" value={text('plate_pattern') ?? ''} onChange={(e) => set({ plate_pattern: e.currentTarget.value.toUpperCase() })} />
              </>
            )}
          </>
        )}
        {r.on === 'device_health' && <Select label="Value" allowDeselect={false} value={text('metric')} data={Object.entries(METRICS).map(([value, label]) => ({ value, label }))} onChange={(v) => v && set({ metric: v })} />}
        {values && (
          <Group grow align="flex-end">
            <Select label={r.on === 'server_disk' ? 'Free disk space (%)' : 'Is'} allowDeselect={false} value={text('op')} data={[{ value: '>', label: 'more than' }, { value: '<', label: 'less than' }]} onChange={(v) => v && set({ op: v })} />
            <NumberInput aria-label="Limit" value={(m.value as number) ?? 0} onChange={(v) => set({ value: Number(v) || 0 })} />
          </Group>
        )}
        {r.on !== 'server_disk' && <Select label="Camera" clearable placeholder="All cameras" value={text('device')} data={[...new Set([...devices.map((d) => d.id), ...(m.device ? [m.device as string] : [])])]} onChange={(v) => set({ device: v ?? undefined })} />}
        <TextInput label="Only between" description="For example 22:00-06:00. Empty = always" placeholder="22:00-06:00" value={text('hours') ?? ''} onChange={(e) => set({ hours: e.currentTarget.value, tz: e.currentTarget.value ? m.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined })} />
        <MultiSelect label="Send to" data={channels.map((c) => ({ value: String(c.id), label: c.name }))} value={r.channels.map(String)} onChange={(v) => setR({ ...r, channels: v.map(Number) })} />
        <NumberInput label="Then wait (seconds)" description="Before the same person, plate or camera is reported again" min={0} value={r.cooldown_s} onChange={(v) => setR({ ...r, cooldown_s: Number(v) || 0 })} />
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>Cancel</Button>
          <Button loading={busy} disabled={!r.name.trim() || !r.channels.length} onClick={save}>Save</Button>
        </Group>
      </Stack>
    </Modal>
  );
}
