import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.SITE_CONFIG || {};
const url = (config.supabaseUrl || "").trim();
const key = (config.supabasePublishableKey || "").trim();
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && key.length > 20;
const BUCKET = "rafael-ana-photos";
const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const $ = (id) => document.getElementById(id);
const authEmail = $("collab-email");
const authButton = $("collab-send");
const signOutButton = $("collab-signout");
const authStatus = $("collab-status");
const noteList = $("recados-lista");
const noteInput = $("recado-texto");
const noteButton = $("salvar-recado");
const noteStatus = $("recado-status");
let supabase = null;
let currentUser = null;

function setAlbumInputs(enabled) {
  document.querySelectorAll(".album-add input[type=file]").forEach((input) => {
    input.disabled = !enabled;
    input.title = enabled ? "Escolha fotos para este momento" : "Entre com seu e-mail para adicionar fotos";
  });
}
function slugify(text) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
function updateControls() {
  const signedIn = Boolean(currentUser);
  authEmail.disabled = !configured || signedIn;
  authButton.disabled = !configured || signedIn;
  signOutButton.hidden = !signedIn;
  setAlbumInputs(configured && signedIn);
  document.querySelectorAll(".photo-upload").forEach((button) => { button.disabled = !configured || !signedIn; });
  noteInput.disabled = !configured || !signedIn;
  noteButton.disabled = !configured || !signedIn;
  if (!configured) {
    authStatus.textContent = "Ainda falta conectar o banco e o armazenamento. Nenhuma foto ou recado será salvo nesta versão.";
    noteStatus.textContent = "Recados compartilhados ainda não foram conectados.";
  } else if (signedIn) {
    authStatus.textContent = "Você entrou. Pode adicionar e administrar apenas o que publicou nesta conta.";
    noteStatus.textContent = "Os recados são públicos; você pode apagar apenas os seus.";
  } else {
    authStatus.textContent = "Entre por link de e-mail para publicar. O conteúdo publicado ficará visível a qualquer visitante.";
    noteStatus.textContent = "Entre com seu e-mail para escrever um recado.";
  }
}
function showError(target, error, fallback) {
  console.error(fallback, error);
  target.textContent = fallback;
}
function validateImage(file) {
  if (!IMAGE_TYPES.has(file.type)) throw new Error("Use JPG, PNG, WebP ou GIF.");
  if (file.size > MAX_BYTES) throw new Error("Cada foto pode ter até 5 MB.");
}
function safeExtension(file) {
  const ext = file.type.split("/")[1].replace(/[^a-z0-9]/gi, "").toLowerCase();
  return ext === "jpeg" ? "jpg" : ext;
}
function photoPath(file) {
  return `${currentUser.id}/${crypto.randomUUID()}.${safeExtension(file)}`;
}

async function loadPhotos() {
  const albums = new Map(Array.from(document.querySelectorAll(".album"), (album) => [slugify(album.querySelector("h3").textContent), album.querySelector(".album-photos")]));
  for (const box of albums.values()) box.replaceChildren();
  const { data, error } = await supabase.from("site_photos").select("id,owner_id,moment_id,file_path,created_at").order("created_at", { ascending: true });
  if (error) { showError(authStatus, error, "Não foi possível carregar as fotos agora."); return; }
  for (const row of data || []) {
    const box = albums.get(row.moment_id);
    if (!box) continue;
    const figure = document.createElement("figure");
    const image = document.createElement("img");
    image.src = supabase.storage.from(BUCKET).getPublicUrl(row.file_path).data.publicUrl;
    image.alt = "Foto de " + box.closest(".album").querySelector("h3").textContent;
    image.loading = "lazy";
    figure.append(image);
    if (currentUser && currentUser.id === row.owner_id) {
      const actions = document.createElement("div"); actions.className = "owner-actions";
      const replaceButton = document.createElement("button"); replaceButton.type = "button"; replaceButton.textContent = "Substituir";
      const replaceInput = document.createElement("input"); replaceInput.type = "file"; replaceInput.accept = Array.from(IMAGE_TYPES).join(","); replaceInput.hidden = true;
      replaceButton.addEventListener("click", () => replaceInput.click());
      replaceInput.addEventListener("change", async () => { const file = replaceInput.files?.[0]; replaceInput.value = ""; if (file) await replacePhoto(row, file, replaceButton); });
      const deleteButton = document.createElement("button"); deleteButton.type = "button"; deleteButton.textContent = "Remover";
      deleteButton.addEventListener("click", async () => { if (confirm("Remover esta foto do álbum?")) await deletePhoto(row, deleteButton); });
      actions.append(replaceButton, deleteButton, replaceInput); figure.append(actions);
    }
    box.append(figure);
  }
}
async function uploadPhoto(momentId, file, button) {
  validateImage(file);
  button.disabled = true;
  try {
    const path = photoPath(file);
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error: rowError } = await supabase.from("site_photos").insert({ owner_id: currentUser.id, moment_id: momentId, file_path: path });
    if (rowError) { await supabase.storage.from(BUCKET).remove([path]); throw rowError; }
    await loadPhotos();
  } finally { button.disabled = false; }
}
async function replacePhoto(row, file, button) {
  try {
    validateImage(file); button.disabled = true;
    const nextPath = photoPath(file);
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(nextPath, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error: updateError } = await supabase.from("site_photos").update({ file_path: nextPath }).eq("id", row.id).select().single();
    if (updateError) { await supabase.storage.from(BUCKET).remove([nextPath]); throw updateError; }
    const { error: oldDeleteError } = await supabase.storage.from(BUCKET).remove([row.file_path]);
    if (oldDeleteError) authStatus.textContent = "Foto substituída. A cópia antiga pode precisar ser removida pelo administrador.";
    await loadPhotos();
  } catch (error) { showError(authStatus, error, error.message || "Não foi possível substituir a foto."); }
  finally { button.disabled = false; }
}
async function deletePhoto(row, button) {
  try {
    button.disabled = true;
    const { error: rowError } = await supabase.from("site_photos").delete().eq("id", row.id);
    if (rowError) throw rowError;
    const { error: fileError } = await supabase.storage.from(BUCKET).remove([row.file_path]);
    if (fileError) authStatus.textContent = "Registro removido; o arquivo pode precisar de limpeza pelo administrador.";
    await loadPhotos();
  } catch (error) { showError(authStatus, error, error.message || "Não foi possível remover a foto."); }
  finally { button.disabled = false; }
}
async function loadNotes() {
  noteList.replaceChildren();
  const { data, error } = await supabase.from("site_recados").select("id,owner_id,body,created_at").order("created_at", { ascending: true });
  if (error) { showError(noteStatus, error, "Não foi possível carregar os recados."); return; }
  if (!data?.length) { noteList.textContent = "Ainda não há recados. Que tal começar?"; return; }
  for (const row of data) {
    const card = document.createElement("div"); card.className = "recado";
    const head = document.createElement("div"); head.className = "recado-head";
    const date = document.createElement("span"); date.textContent = new Date(row.created_at).toLocaleString("pt-BR"); head.append(date);
    if (currentUser && currentUser.id === row.owner_id) {
      const del = document.createElement("button"); del.type = "button"; del.className = "recado-delete"; del.textContent = "Apagar meu recado";
      del.addEventListener("click", async () => {
        if (!confirm("Apagar este recado?")) return;
        del.disabled = true;
        const { error: deleteError } = await supabase.from("site_recados").delete().eq("id", row.id);
        if (deleteError) showError(noteStatus, deleteError, "Não foi possível apagar o recado."); else { noteStatus.textContent = "Recado apagado."; await loadNotes(); }
      }); head.append(del);
    }
    const body = document.createElement("div"); body.className = "recado-body"; body.textContent = row.body;
    card.append(head, body); noteList.append(card);
  }
}

if (!configured) {
  updateControls();
} else {
  supabase = createClient(url, key);
  updateControls();
  authButton.addEventListener("click", async () => {
    const email = authEmail.value.trim();
    if (!email) { authStatus.textContent = "Informe seu e-mail para receber o link."; return; }
    authButton.disabled = true; authStatus.textContent = "Enviando link de acesso...";
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    authButton.disabled = false;
    authStatus.textContent = error ? "Não foi possível enviar o link. Confira o e-mail e tente de novo." : "Link enviado. Confira a caixa de entrada e volte por ele para colaborar.";
  });
  signOutButton.addEventListener("click", async () => { const { error } = await supabase.auth.signOut(); if (error) showError(authStatus, error, "Não foi possível sair."); });
  document.querySelectorAll(".album").forEach((album) => {
    const input = album.querySelector(".album-add input[type=file]");
    const label = album.querySelector(".album-add");
    const button = document.createElement("button"); button.type = "button"; button.className = "album-add photo-upload"; button.textContent = "Enviar fotos"; button.disabled = true;
    label.parentElement.insertBefore(button, label);
    label.hidden = true;
    button.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const files = Array.from(input.files || []); input.value = "";
      for (const file of files) {
        try { await uploadPhoto(slugify(album.querySelector("h3").textContent), file, button); authStatus.textContent = "Foto publicada no álbum."; }
        catch (error) { showError(authStatus, error, error.message || "Não foi possível enviar a foto."); break; }
      }
    });
  });
  noteButton.addEventListener("click", async () => {
    const body = noteInput.value.trim();
    if (!body) { noteStatus.textContent = "Escreva um recado antes de guardar."; return; }
    noteButton.disabled = true;
    const { error } = await supabase.from("site_recados").insert({ owner_id: currentUser.id, body });
    noteButton.disabled = false;
    if (error) { showError(noteStatus, error, "Não foi possível guardar o recado."); return; }
    noteInput.value = ""; noteStatus.textContent = "Recado publicado."; await loadNotes();
  });
  supabase.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    updateControls();
    setTimeout(() => { loadPhotos(); loadNotes(); }, 0);
  });
  supabase.auth.getSession().then(({ data, error }) => {
    if (error) showError(authStatus, error, "Não foi possível verificar o acesso.");
    currentUser = data?.session?.user || null; updateControls(); loadPhotos(); loadNotes();
  });
}
