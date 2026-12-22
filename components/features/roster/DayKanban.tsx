'use client';
import * as React from 'react';
import { format } from 'date-fns';
import { Plus, Clock, ArrowRight, CheckCircle2, Trash2, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { db } from '@/lib/db/dexie';
import { enqueueOp } from '@/lib/sync/engine';
import type { Attendance, Profile, TaskItem, TaskStatus, UserRole, Workplace } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/forms/SelectField';
import { SegmentedControl } from '@/components/forms/SegmentedControl';
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerFooter,
} from '@/components/ui/drawer';

interface DayKanbanProps {
  role: UserRole;
  userId: string;
  orgId: string;
  workplace: Workplace | undefined;
  members: Profile[];
  tasks: TaskItem[];
  attendance: Attendance[];
}

const COLUMNS: { id: TaskStatus; label: string; badge: 'secondary' | 'soft' | 'success' }[] = [
  { id: 'todo', label: 'To do', badge: 'secondary' },
  { id: 'in_progress', label: 'In progress', badge: 'soft' },
  { id: 'done', label: 'Done', badge: 'success' },
];

export function DayKanban({
  role,
  userId,
  orgId,
  workplace,
  members,
  tasks,
  attendance,
}: DayKanbanProps) {
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [assigneeId, setAssigneeId] = React.useState(members[0]?.id ?? '');
  const [dueTime, setDueTime] = React.useState('12:00');
  const [filterMode, setFilterMode] = React.useState<'all' | 'mine'>('all');

  // Task Detail Sheet State
  const [activeTask, setActiveTask] = React.useState<TaskItem | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDesc, setEditDesc] = React.useState('');
  const [editStatus, setEditStatus] = React.useState<TaskStatus>('todo');
  const [editAssignee, setEditAssignee] = React.useState('');
  const [editDue, setEditDue] = React.useState('');

  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const canCreate = role === 'supervisor' || role === 'workplace_manager';

  const visibleTasks = tasks.filter((t) => {
    if (workplace && t.workplace_id !== workplace.id) return false;
    if (role === 'team_member' && t.assignee_id !== userId) return false;
    if (filterMode === 'mine' && t.assignee_id !== userId) return false;
    return true;
  });

  const openTaskDetail = (t: TaskItem) => {
    setActiveTask(t);
    setEditTitle(t.title);
    setEditDesc(t.description ?? '');
    setEditStatus(t.status);
    setEditAssignee(t.assignee_id ?? '');
    setEditDue(t.due_time ?? '12:00');
  };

  const moveTask = async (task: TaskItem, nextStatus: TaskStatus) => {
    const completedAt = nextStatus === 'done' ? new Date().toISOString() : null;
    const nowIso = new Date().toISOString();
    await db.tasks.update(task.id, {
      status: nextStatus,
      completed_at: completedAt,
      updated_at: nowIso,
      _sync: 'pending',
    });
    await enqueueOp('task.move', {
      taskId: task.id,
      status: nextStatus,
      position: task.position,
      completedAt,
    });
    toast.success(`Moved to ${nextStatus.replace('_', ' ')}`);
  };

  const saveTaskDetails = async () => {
    if (!activeTask) return;
    const nowIso = new Date().toISOString();
    const completedAt =
      editStatus === 'done' ? activeTask.completed_at ?? nowIso : null;

    await db.tasks.update(activeTask.id, {
      ...(canCreate
        ? {
            title: editTitle.trim() || activeTask.title,
            description: editDesc.trim() || null,
            assignee_id: editAssignee || null,
            due_time: editDue || null,
          }
        : {}),
      status: editStatus,
      completed_at: completedAt,
      updated_at: nowIso,
      _sync: 'pending',
    });
    await enqueueOp('task.upsert', {
      id: activeTask.id,
      org_id: activeTask.org_id,
      workplace_id: activeTask.workplace_id,
      ...(canCreate
        ? {
            title: editTitle.trim() || activeTask.title,
            description: editDesc.trim() || null,
            assignee_id: editAssignee || null,
            due_time: editDue || null,
          }
        : {}),
      status: editStatus,
      position: activeTask.position,
      completed_at: completedAt,
      updated_at: nowIso,
    });
    setActiveTask(null);
    toast.success('Task updated');
  };

  const deleteTask = async () => {
    if (!activeTask || !canCreate) return;
    await db.tasks.delete(activeTask.id);
    await enqueueOp('task.delete', { id: activeTask.id });
    setActiveTask(null);
    toast.success('Task deleted');
  };

  const createTask = async () => {
    if (!title.trim() || !workplace) return;
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const taskPayload = {
      id,
      org_id: orgId,
      workplace_id: workplace.id,
      assignee_id: assigneeId || null,
      task_date: todayStr,
      title: title.trim(),
      description: description.trim() || null,
      status: 'todo' as const,
      position: Date.now(),
      due_time: dueTime,
      completed_at: null,
      updated_at: nowIso,
    };
    await db.tasks.put({ ...taskPayload, _sync: 'pending' });
    void enqueueOp('task.upsert', taskPayload);
    setOpen(false);
    setTitle('');
    setDescription('');
    toast.success('Task added');
  };

  const memberOptions = members.map((m) => ({
    value: m.id,
    label: m.full_name,
    sublabel: m.phone_e164,
    avatarText: m.full_name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2),
  }));

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {COLUMNS.map((c) => {
            const cnt = visibleTasks.filter((t) => t.status === c.id).length;
            return (
              <Badge key={c.id} variant={c.badge} className="text-[10px] px-2 py-0.5">
                {c.label} {cnt}
              </Badge>
            );
          })}
        </div>
        {canCreate ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Task
          </Button>
        ) : null}
      </div>

      {role !== 'team_member' ? (
        <SegmentedControl
          value={filterMode}
          onChange={(v) => setFilterMode(v as 'all' | 'mine')}
          options={[
            { value: 'all', label: `All Site Tasks (${visibleTasks.length})` },
            { value: 'mine', label: 'Assigned to Me' },
          ]}
        />
      ) : null}

      {/* Mobile horizontal snap-scroll columns */}
      <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar">
        {COLUMNS.map((col) => {
          const colTasks = visibleTasks.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              className="w-[84%] shrink-0 snap-center rounded-[22px] border border-border/70 bg-muted/50 p-3 space-y-2"
            >
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider">{col.label}</span>
                <Badge variant={col.badge}>{colTasks.length}</Badge>
              </div>

              {colTasks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
                  No tasks in {col.label}
                </div>
              ) : (
                colTasks.map((t) => {
                  const assignee = members.find((m) => m.id === t.assignee_id);
                  const openAtt = attendance.find(
                    (a) => a.user_id === t.assignee_id && !a.check_out_at,
                  );
                  const nextCol: TaskStatus =
                    t.status === 'todo'
                      ? 'in_progress'
                      : t.status === 'in_progress'
                        ? 'done'
                        : 'todo';

                  return (
                    <Card
                      key={t.id}
                      onClick={() => openTaskDetail(t)}
                      className="rounded-2xl cursor-pointer active:scale-[0.99] transition-transform"
                    >
                      <CardContent className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold leading-snug">{t.title}</p>
                          {t.due_time ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary-soft px-1.5 py-0.5 text-[10px] font-bold text-primary tabular-nums">
                              <Clock className="h-3 w-3" />
                              {t.due_time}
                            </span>
                          ) : null}
                        </div>

                        {t.description ? (
                          <p className="flex items-center gap-1 text-[11px] text-muted-foreground line-clamp-1">
                            <FileText className="h-3 w-3 shrink-0" />
                            <span>{t.description}</span>
                          </p>
                        ) : null}

                        <div className="flex items-center justify-between pt-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar
                              className={`h-7 w-7 text-[10px] ring-2 ring-offset-1 ring-offset-background ${
                                openAtt ? 'ring-emerald-500' : 'ring-slate-300 dark:ring-slate-700'
                              }`}
                            >
                              <AvatarFallback>
                                {(assignee?.full_name ?? 'U').slice(0, 2)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold">
                                {assignee?.full_name ?? 'Unassigned'}
                              </p>
                              <p className="text-[10px] text-muted-foreground tabular-nums">
                                {openAtt
                                  ? `On site since ${openAtt.check_in_at.slice(11, 16)}`
                                  : 'Not checked in'}
                              </p>
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant={t.status === 'done' ? 'secondary' : 'soft'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void moveTask(t, nextCol);
                            }}
                            className="h-8 px-2.5 text-[11px] shrink-0"
                          >
                            {t.status === 'done' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <>
                                Move <ArrowRight className="h-3 w-3" />
                              </>
                            )}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          );
        })}
      </div>

      {/* Add Day Task Sheet */}
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Add Day Task</DrawerTitle>
            <DrawerDescription>Assign a task for {workplace?.name ?? 'this site'}.</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Task Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Deep clean lobby"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Description / Checklist</Label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional instructions..."
              />
            </div>
            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <SelectField
                value={assigneeId}
                onChange={setAssigneeId}
                searchable
                searchPlaceholder="Search team by name or mobile..."
                title="Select Assignee"
                options={memberOptions}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Due Time</Label>
              <Input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
              />
            </div>
          </div>

          <DrawerFooter>
            <Button size="lg" className="w-full" onClick={createTask}>
              Create Task
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Task Details & Edit Sheet */}
      <Drawer open={Boolean(activeTask)} onOpenChange={(o) => !o && setActiveTask(null)}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Task Details</DrawerTitle>
            <DrawerDescription>
              {workplace?.name ?? 'Site'} · {activeTask?.task_date}
            </DrawerDescription>
          </DrawerHeader>

          {activeTask ? (
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label>Status</Label>
                <SegmentedControl
                  value={editStatus}
                  onChange={(v) => setEditStatus(v as TaskStatus)}
                  options={[
                    { value: 'todo', label: 'To do' },
                    { value: 'in_progress', label: 'In progress' },
                    { value: 'done', label: 'Done' },
                  ]}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input
                  value={editTitle}
                  disabled={!canCreate}
                  onChange={(e) => setEditTitle(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  value={editDesc}
                  disabled={!canCreate}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="No description"
                />
              </div>

              {canCreate ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Assignee</Label>
                    <SelectField
                      value={editAssignee}
                      onChange={setEditAssignee}
                      searchable
                      searchPlaceholder="Search team by name or mobile..."
                      title="Change Assignee"
                      options={memberOptions}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Due Time</Label>
                    <Input
                      type="time"
                      value={editDue}
                      onChange={(e) => setEditDue(e.target.value)}
                    />
                  </div>
                </>
              ) : null}

              {activeTask.completed_at ? (
                <p className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Completed at {new Date(activeTask.completed_at).toLocaleString('en-GB')}
                </p>
              ) : null}
            </div>
          ) : null}

          <DrawerFooter className="flex-row gap-2">
            {canCreate ? (
              <Button variant="destructive" size="lg" onClick={() => void deleteTask()}>
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
            <Button size="lg" className="flex-1" onClick={() => void saveTaskDetails()}>
              Save Changes
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
