export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  res.setHeader("Cache-Control", "no-store");
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: "Faltan variables de entorno de Supabase en Vercel." });
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return res.status(401).json({ error: "No autorizado." });
  }

  try {
    // 1. Verificar usuario actual y confirmar que es superadmin
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${token}` }
    });
    if (!userRes.ok) return res.status(401).json({ error: "SesiÃ³n invÃ¡lida." });
    const caller = await userRes.json();

    const saRes = await fetch(
      `${supabaseUrl}/rest/v1/superadmins?email=eq.${encodeURIComponent((caller.email || "").toLowerCase())}&select=email`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    if (!saRes.ok) return res.status(502).json({ error: "No se pudo verificar el acceso." });
    const saList = await saRes.json();
    if (!Array.isArray(saList) || saList.length === 0) {
      return res.status(403).json({ error: "Acceso denegado: solo Super Admin." });
    }

    const { id, slug, custom_domain, email, password, plan, monthly_fee, status, expires_at, config, products } = req.body || {};
    const validText = (value, pattern) => typeof value === "string" && pattern.test(value);
    if (!validText(email, /^[^\s@]+@[^\s@]+\.[^\s@]+$/) ||
        !validText(password, /^.{8,72}$/) || !validText(id, /^[a-z0-9_-]{1,100}$/i) ||
        !validText(slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/) || slug.length > 63 ||
        !validText(expires_at, /^\d{4}-\d{2}-\d{2}$/) ||
        !validText(plan, /^(?:basico|pro|pro_dominio)(?:_anual|_permanente)?$/) ||
        !["active", "suspended"].includes(status) || !Number.isFinite(monthly_fee) || monthly_fee < 0 ||
        !config || typeof config !== "object" || Array.isArray(config) ||
        !validText(config.name, /\S/) || !validText(config.whatsapp, /^[1-9]\d{7,14}$/) ||
        !Array.isArray(products)) {
      return res.status(400).json({ error: "Verifica los datos obligatorios de la tienda." });
    }

    // 2. Crear usuario en Supabase Auth
    const createAuthRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        email_confirm: true
      })
    });
    const authData = await createAuthRes.json();
    if (!createAuthRes.ok) {
      return res.status(400).json({ error: authData.msg || authData.message || "No se pudo crear el usuario en Auth." });
    }

    // 3. Insertar tienda en public.stores vinculada a owner_id
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/stores`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        id,
        owner_id: authData.id,
        slug,
        custom_domain: custom_domain || null,
        email: email.trim().toLowerCase(),
        plan: plan || "pro",
        monthly_fee,
        status,
        expires_at,
        config: config || {},
        products: products || [],
        stats: { visits: 0, whatsappClicks: 0, daily: {} }
      })
    });
    const inserted = await insertRes.json();
    if (!insertRes.ok) {
      if (insertRes.status >= 500) {
        return res.status(502).json({ error: "No se pudo confirmar la creación de la tienda." });
      }
      const rollback = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authData.id)}`, {
        method: "DELETE",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
      });
      if (!rollback.ok) {
        console.error("No se pudo revertir el alta de Auth", authData.id, rollback.status);
        return res.status(502).json({ error: "No se pudo completar el alta. Revisa la cuenta en Supabase Auth." });
      }
      return res.status(insertRes.status === 409 ? 409 : 400).json({
        error: insertRes.status === 409 ? "El nombre de enlace, correo o dominio ya está registrado." : "No se pudo guardar la tienda."
      });
    }

    return res.status(200).json({ store: Array.isArray(inserted) ? inserted[0] : inserted });
  } catch (err) {
    console.error("Error en el alta de tienda", err);
    return res.status(500).json({ error: "No se pudo completar el alta." });
  }
}
