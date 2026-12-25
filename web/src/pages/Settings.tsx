import { ActionIcon, Alert, Badge, Button, Card, Code, CopyButton, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Table, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconDownload, IconLogout, IconTrash } from '@tabler/icons-react';
import dayjs from 'dayjs';
import { useCallback, useEffect, useState } from 'react';
import { api, errText } from '../api';

interface Key {
  id: number;
  name: string;
  prefix: string;
  role: string;
  last_used_ms: number;
  key?: string;
}
interface Retention {
  days: number;
  protected_days: number;
  max_disk_gb: number;
}
interface Status {
  retention: Retention;
  images_bytes: number;
  disk_free_bytes: number;
  disk_total_bytes: number;
  detections: number;
}
interface Session {
  auth_required: boolean;
  role?: string;
  name?: string;
}

const gb = (b: number) => `${(b / 1e9).toFixed(1)} GB`;
const bad = (e: unknown) => notifications.show({ message: errText(e), color: 'red' });
const ROLE: Record<string, string> = { read: 'Can look', admin: 'Can do everything', camera: 'Camera: can only send events' };

export function SettingsPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [keys, setKeys] = useState<Key[]>([]);
  const [st, setSt] = useState<Status | null>(null);
  const [ret, setRet] = useState<Retention | null>(null);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('camera');
  const [fresh, setFresh] = useState<Key | null>(null);
  const [gone, setGone] = useState<Key | null>(null);
  const [cleaning, setCleaning] = useState(false);

  const load = useCallback(async () => {
    try {
      setSession(await api<Session>('/api/v1/session'));
      const [k, s] = await Promise.all([api<{ data: Key[] }>('/api/v1/keys'), api<Status>('/api/v1/maintenance')]);
      setKeys(k.data ?? []);
      setSt(s);
      setRet(s.retention);
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const addKey = () =>
    api<Key>('/api/v1/keys', { method: 'POST', body: JSON.stringify({ name: name.trim(), role }) }).then((k) => {
      setFresh(k);
      setName('');
      load();
    }, bad);
  const saveRetention = () =>
    api('/api/v1/settings/retention', { method: 'PUT', body: JSON.stringify(ret) }).then(() => {
      notifications.show({ message: 'Saved. Old data is removed within the next hour.', color: 'teal' });
      load();
    }, bad);
  const clean = () => {
    setCleaning(true);
    api<{ events_deleted: number }>('/api/v1/maintenance/run', { method: 'POST' })
      .then((r) => (notifications.show({ message: `${r.events_deleted} detections removed`, color: 'teal' }), load()), bad)
      .finally(() => setCleaning(false));
  };
  const logout = () => api('/api/v1/logout', { method: 'POST' }).then(() => location.reload(), bad);

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3}>Settings</Title>
        {session?.auth_required && <Button variant="default" leftSection={<IconLogout size={16} />} onClick={logout}>Sign out</Button>}
      </Group>
      {error && <Alert color="red" title="Could not load the settings">{error}</Alert>}
      {session && !session.auth_required && (
        <Alert color="yellow" title="This dashboard is open to everybody in your network">
          Set a key and start the server again. On Windows: <Code>.\start.ps1 -NewKey</Code>
        </Alert>
      )}

      {st && ret && (
        <Card withBorder radius="md">
          <Title order={5}>How long to keep data</Title>
          <Text size="sm" c="dimmed" mb="sm">
            {st.detections.toLocaleString()} detections, {gb(st.images_bytes)} of pictures. The disk has {gb(st.disk_free_bytes)} free of {gb(st.disk_total_bytes)}.
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <NumberInput label="Keep for (days)" description="0 = forever" min={0} max={36500} value={ret.days} onChange={(v) => setRet({ ...ret, days: Number(v) || 0 })} />
            <NumberInput label="Named people and labelled plates (days)" description="0 = forever" min={0} max={36500} value={ret.protected_days} onChange={(v) => setRet({ ...ret, protected_days: Number(v) || 0 })} />
            <NumberInput label="At most (GB of pictures)" description="0 = no limit; the oldest go first" min={0} value={ret.max_disk_gb} onChange={(v) => setRet({ ...ret, max_disk_gb: Number(v) || 0 })} />
          </SimpleGrid>
          <Group mt="md">
            <Button disabled={JSON.stringify(ret) === JSON.stringify(st.retention)} onClick={saveRetention}>Save</Button>
            <Button variant="default" loading={cleaning} onClick={clean}>Clean up now</Button>
          </Group>
        </Card>
      )}

      {!error && (
        <Card withBorder radius="md">
          <Title order={5}>Keys</Title>
          <Text size="sm" c="dimmed" mb="sm">For people, programs and cameras. Give each its own, so that you can withdraw one without changing the others.</Text>
          <Group align="flex-end">
            <TextInput label="Name" placeholder="Gate camera" value={name} onChange={(e) => setName(e.currentTarget.value)} />
            <Select label="Role" allowDeselect={false} w={260} value={role} onChange={(v) => v && setRole(v)} data={Object.entries(ROLE).map(([value, label]) => ({ value, label }))} />
            <Button disabled={!name.trim()} onClick={addKey}>Create key</Button>
          </Group>
          <Table mt="sm">
            <Table.Tbody>
              {keys.map((k) => (
                <Table.Tr key={k.id}>
                  <Table.Td>
                    <Text size="sm" fw={600}>{k.name}</Text>
                    <Text size="xs" c="dimmed">{k.prefix}… · {k.last_used_ms ? `last used ${dayjs(k.last_used_ms).format('DD MMM YYYY, HH:mm')}` : 'never used'}</Text>
                  </Table.Td>
                  <Table.Td><Badge variant="light">{ROLE[k.role] ?? k.role}</Badge></Table.Td>
                  <Table.Td ta="right"><ActionIcon variant="subtle" color="red" aria-label={`Withdraw ${k.name}`} onClick={() => setGone(k)}><IconTrash size={16} /></ActionIcon></Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Card>
      )}

      {!error && (
        <Card withBorder radius="md">
          <Title order={5}>Backup</Title>
          <Text size="sm" c="dimmed" mb="sm">The file contains everything the server knows, including faces and keys. Store it as carefully as a password.</Text>
          <Group>
            <Button component="a" href="/api/v1/backup" variant="default" leftSection={<IconDownload size={16} />}>Database</Button>
            <Button component="a" href="/api/v1/backup?images=true" variant="default" leftSection={<IconDownload size={16} />}>Database and pictures</Button>
          </Group>
        </Card>
      )}

      <Modal opened={!!fresh} onClose={() => setFresh(null)} title="Your new key" centered>
        <Text size="sm" mb="sm">Copy it now. It is shown only this once.</Text>
        <Code block>{fresh?.key}</Code>
        <Group justify="flex-end" mt="md">
          <CopyButton value={fresh?.key ?? ''}>{({ copied, copy }) => <Button variant="light" onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>}</CopyButton>
          <Button onClick={() => setFresh(null)}>Done</Button>
        </Group>
      </Modal>
      <Modal opened={!!gone} onClose={() => setGone(null)} title={`Withdraw ${gone?.name}?`} centered>
        <Text size="sm">Whoever uses this key loses access at once.</Text>
        <Group justify="flex-end" mt="md">
          <Button variant="default" onClick={() => setGone(null)} data-autofocus>Cancel</Button>
          <Button color="red.8" onClick={() => api(`/api/v1/keys/${gone!.id}`, { method: 'DELETE' }).then(() => (setGone(null), load()), bad)}>Withdraw</Button>
        </Group>
      </Modal>
    </Stack>
  );
}
