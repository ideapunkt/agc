import { NextRequest, NextResponse } from 'next/server'
import { redirect303 } from '@/server/http'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'

export async function POST(req: NextRequest) {
  const admin = await requireAdmin()
  const form = await req.formData()
  const pb = await authService()
  const list = await pb.collection('instance_settings').getList(1, 1)
  const row = list.items[0]
  if (!row) return redirect303(req, '/admin')
  await pb.collection('instance_settings').update(row.id, {
    max_videos_per_user: Number(form.get('max_videos_per_user') || 0),
    max_videos_instance: Number(form.get('max_videos_instance') || 0),
    quota_window_days: Number(form.get('quota_window_days') || 30),
  })
  await pb.collection('audit_log').create({
    user: admin.id,
    action: 'update_instance_settings',
    target_type: 'instance_settings',
    target_id: row.id,
  })
  return redirect303(req, '/admin')
}
