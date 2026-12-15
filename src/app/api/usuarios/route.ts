import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireRol, ADMIN } from '@/lib/auth-api'

export const dynamic = 'force-dynamic'

// Alta y edición de usuarios — SOLO administrador.
// Además de la fila en `usuarios`, crea/actualiza su acceso en Supabase Auth
// (usuario@gon.optios + contraseña cifrada). Antes solo se guardaba la fila y la contraseña se perdía.
const ROLES = new Set(['administrador', 'gerente', 'vendedor', 'repartidor', 'web'])
const emailDe = (u: string) => `${u}@gon.optios`

type Sb = ReturnType<typeof createAdminClient>

// Crea el acceso; si el correo ya existía en Auth (cuenta huérfana), le pone la contraseña nueva.
async function accesoAuth(sb: Sb, username: string, password: string): Promise<string> {
  const email = emailDe(username)
  const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true })
  if (!error && data.user) return data.user.id
  if (error && !/already|registered|exists/i.test(error.message)) throw new Error(error.message)
  for (let page = 1; page <= 20; page++) {
    const { data: l, error: e2 } = await sb.auth.admin.listUsers({ page, perPage: 200 })
    if (e2) throw new Error(e2.message)
    const u = l.users.find(x => x.email?.toLowerCase() === email)
    if (u) {
      const { error: e3 } = await sb.auth.admin.updateUserById(u.id, { password })
      if (e3) throw new Error(e3.message)
      return u.id
    }
    if (l.users.length < 200) break
  }
  throw new Error('No se pudo crear el acceso')
}

export async function POST(req: NextRequest) {
  const g = await requireRol(ADMIN); if (!g.ok) return g.res
  try {
    const b = await req.json() as Record<string, unknown>
    const sb = createAdminClient()
    const username = String(b.username ?? '').trim().toLowerCase()
    const password = String(b.password ?? '')
    const nombre = String(b.nombre ?? '').trim()
    const rol = String(b.rol ?? '')
    if (!nombre) return NextResponse.json({ ok: false, error: 'Falta el nombre' }, { status: 400 })
    if (!ROLES.has(rol)) return NextResponse.json({ ok: false, error: 'Rol no válido' }, { status: 400 })
    if (password && password.length < 6) return NextResponse.json({ ok: false, error: 'La contraseña debe tener al menos 6 caracteres' }, { status: 400 })

    const datos = {
      nombre,
      apodo: String(b.apodo ?? '').trim() || nombre.split(/\s+/)[0],
      iniciales: String(b.iniciales ?? '').trim() || nombre.split(/\s+/).map(n => n[0]).join('').slice(0, 2).toUpperCase(),
      rol,
      sucursal: String(b.sucursal ?? '') || null,
      nombre_receta: String(b.nombre_receta ?? '').trim(),
      activo: b.activo !== false,
    }

    // ── Editar ──
    if (b.id) {
      const { data: u } = await sb.from('usuarios').select('id, username, auth_user_id').eq('id', String(b.id)).single()
      if (!u) return NextResponse.json({ ok: false, error: 'No existe ese usuario' }, { status: 404 })
      let authId = u.auth_user_id as string | null
      if (password) {
        if (authId) {
          const { error } = await sb.auth.admin.updateUserById(authId, { password })
          if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
        } else {
          authId = await accesoAuth(sb, u.username, password)   // usuario sin acceso (como los creados antes) → se lo crea
        }
      }
      const { error } = await sb.from('usuarios').update({ ...datos, auth_user_id: authId }).eq('id', u.id)
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
      return NextResponse.json({ ok: true, sinAcceso: !authId })
    }

    // ── Nuevo ──
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) return NextResponse.json({ ok: false, error: 'Username: 3 a 30 letras, números, punto o guion' }, { status: 400 })
    if (!password) return NextResponse.json({ ok: false, error: 'La contraseña es requerida para nuevos usuarios' }, { status: 400 })
    const { data: ya } = await sb.from('usuarios').select('id').eq('username', username).maybeSingle()
    if (ya) return NextResponse.json({ ok: false, error: 'Ese username ya existe' }, { status: 400 })
    const authId = await accesoAuth(sb, username, password)
    const { error } = await sb.from('usuarios').insert({ ...datos, username, auth_user_id: authId })
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 500 })
  }
}
