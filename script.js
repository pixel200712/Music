/* =========================================================
   VARIABLES
========================================================= */
let dirHandle = null;
let filesData = [];
let selectedToDelete = [];
let currentDir = null;
let pathStack = []; 

/* =========================================================
   MENÚ
========================================================= */
const menuBtn = document.getElementById("menuBtn");
const sideMenu = document.getElementById("sideMenu");

menuBtn.addEventListener("click", () => {
    sideMenu.classList.toggle("open");
    menuBtn.classList.toggle("active");
});

// Cerrar menú al seleccionar una opción
document.querySelectorAll("#sideMenu .menu-option").forEach(opt => {
    opt.addEventListener("click", () => {
        sideMenu.classList.remove("open");
        menuBtn.classList.remove("active");
    });
});

/* =========================================================
   SELECCIONAR CARPETA PRINCIPAL
========================================================= */
async function pickFolder() {
    try {
        dirHandle = await window.showDirectoryPicker();
        currentDir = dirHandle;
        pathStack = [];
        filesData = [];

        await leerCarpeta(dirHandle, "");

        await mostrarContenidoDirecto(currentDir);

        document.getElementById("status").innerHTML =
            `📂 Carpeta cargada: <b>${filesData.length}</b> archivos`;

        updateFolderButton("back");

    } catch (err) {
        console.log("Selección cancelada");
    }
}

/* =========================================================
   BOTÓN SELECT / BACK
========================================================= */
function updateFolderButton(state = "select") {
    const btn = document.getElementById("folderBtn");

    if (state === "select") {
        btn.innerText = "📁 Seleccionar carpeta";
        btn.onclick = pickFolder;
        return;
    }

    btn.innerText = "⬅ Volver a carpeta";
    btn.onclick = volverAExplorador;
}

/* =========================================================
   VOLVER A LA CARPETA ACTUAL
========================================================= */
function volverAExplorador() {
    if (!currentDir) return;

    document.getElementById("results").innerHTML = "";
    mostrarContenidoDirecto(currentDir);
}

/* =========================================================
   MOSTRAR CONTENIDO DIRECTO
========================================================= */
async function mostrarContenidoDirecto(directoryHandle) {
    const preview = document.getElementById("folderPreview");
    preview.innerHTML = "";

    let carpetas = [];
    let archivos = [];

    for await (const entry of directoryHandle.values()) {
        if (entry.kind === "directory") carpetas.push(entry.name);
        else archivos.push(entry.name);
    }

    // Título
    preview.innerHTML = `
        <h3>📁 Explorando: <b>${directoryHandle.name || " raíz"}</b></h3>
        ${pathStack.length > 0 ? `<button id="backBtn">⬅ Volver</button>` : ""}
        <hr>
    `;

    /* LIMITAR CARPETAS A SOLO 5 + "Mostrar más" */
    let hiddenFolders = [];
    if (carpetas.length > 5) {
        hiddenFolders = carpetas.slice(5);
        carpetas = carpetas.slice(0, 5);
    }

    if (carpetas.length > 0) {
        preview.innerHTML += `<h4>📁 Carpetas (${carpetas.length})</h4>`;
        carpetas.forEach(carp => {
            preview.innerHTML += `
                <div class="folder-item" data-folder="${carp}">
                    📁 ${carp}
                </div>`;
        });

        if (hiddenFolders.length > 0) {
            preview.innerHTML += `
                <button id="showMoreFolders">+ ${hiddenFolders.length} más</button>
            `;
        }
    }

    // Archivos
    if (archivos.length > 0) {
        preview.innerHTML += `<h4>📄 Archivos (${archivos.length})</h4>`;
        archivos.forEach(arc => {
            preview.innerHTML += `<div class="file-item">📄 ${arc}</div>`;
        });
    }

    /* EVENTO: entrar a subcarpeta */
    document.querySelectorAll(".folder-item").forEach(el => {
        el.addEventListener("click", async () => {
            const name = el.dataset.folder;
            const newDir = await directoryHandle.getDirectoryHandle(name);

            pathStack.push(directoryHandle);
            currentDir = newDir;

            mostrarContenidoDirecto(newDir);
        });
    });

    /* EVENTO: mostrar más carpetas */
    if (document.getElementById("showMoreFolders")) {
        document.getElementById("showMoreFolders").addEventListener("click", () => {
            carpetas = carpetas.concat(hiddenFolders);
            mostrarContenidoDirecto(directoryHandle);
        });
    }

    /* EVENTO: volver */
    if (pathStack.length > 0) {
        document.getElementById("backBtn").addEventListener("click", () => {
            currentDir = pathStack.pop();
            mostrarContenidoDirecto(currentDir);
        });
    }
}

/* =========================================================
   LEER TODO (RECURSIVO)
========================================================= */
async function leerCarpeta(directory, rutaActual) {
    for await (const entry of directory.values()) {

        const nuevaRuta = rutaActual ? `${rutaActual}/${entry.name}` : entry.name;

        if (entry.kind === "file") {
            const file = await entry.getFile();
            filesData.push({
                name: file.name,
                size: file.size,
                path: nuevaRuta,
                handle: entry
            });
        }

        if (entry.kind === "directory") {
            await leerCarpeta(entry, nuevaRuta);
        }
    }
}

/* =========================================================
   NORMALIZACIÓN DE NOMBRES
========================================================= */
function normalizeName(name) {
    const ext = name.split(".").pop().toLowerCase();
    const base = name.replace("." + ext, "");

    const clean = base
        .toLowerCase()
        .replace(/\(.*?\)/g, "")
        .replace(/copia|copy/g, "")
        .replace(/[0-9]+$/g, "")
        .replace(/[\s_\-]+/g, "")
        .trim();

    return clean + "." + ext;
}

/* =========================================================
   SCAN DUPLICADOS
========================================================= */
function scanDuplicates() {
    if (!dirHandle) {
        showError("Selecciona una carpeta primero");
        return;
    }

    // Cambiar botón
    updateFolderButton("back");

    // Limpia explorador
    document.getElementById("folderPreview").innerHTML = "";

    // 🔥 Mostrar animación
    const box = document.getElementById("results");
    box.innerHTML = `
        <div class="loading">
            <div class="spinner"></div>
            <p>Escaneando duplicados...</p>
        </div>
    `;

    // Pequeño delay para que sí se vea la animación
    setTimeout(() => {
        const map = {};
        const duplicates = {};

        filesData.forEach(f => {
            const key = normalizeName(f.name);
            if (!map[key]) map[key] = [];
            map[key].push(f);
        });

        for (const key in map) {
            if (map[key].length > 1) duplicates[key] = map[key];
        }

        // Ahora sí renderizamos resultados
        renderDuplicates(duplicates);

    }, 5000); // 300ms para que anime suave
}

/* =========================================================
   RENDER DUPLICADOS (VERSIÓN ULTRA OPTIMIZADA)
========================================================= */
function renderDuplicates(dups) {
    const box = document.getElementById("results");
    const deleteBar = document.getElementById("deleteBar");

    // Limpia el loader / animación
    box.innerHTML = "";
    selectedToDelete = [];

    const grupos = Object.keys(dups);

    // ❌ No hay duplicados
    if (grupos.length === 0) {
        box.innerHTML = `
            <div class="no-dup">
                <span class="big-check">✔</span>
                <p>No se encontraron archivos duplicados.</p>
            </div>
        `;
        deleteBar.style.display = "none";
        return;
    }

    // 🔁 Sí hay duplicados
    box.innerHTML = `<h2>🔁 Archivos Duplicados</h2>`;

    let html = "";

    grupos.forEach(grupo => {
        const lista = dups[grupo];
        const original = lista[0];
        const copias = lista.slice(1);

        if (copias.length === 0) return;

        html += `
        <div class="dup-item">

            <div class="dup-left">
                <h3>🟩 Original</h3>
                <p>${original.path}</p>
            </div>

            <div class="dup-right">
                <h3>🟥 Copias (marcadas)</h3>

                ${copias.map(c => `
                    <label class="dup-row">
                        <input type="checkbox" class="dup-check" data-path="${c.path}" checked>
                        <span>${c.path}</span>
                    </label>
                `).join("")}

            </div>

        </div>`;
    });

    box.innerHTML += html;

    // Eventos
    document.querySelectorAll(".dup-check").forEach(cb =>
        cb.addEventListener("change", updateDeleteList)
    );

    updateDeleteList();
}

/* =========================================================
   BORRAR ARCHIVOS
========================================================= */
document.getElementById("deleteBtn").addEventListener("click", async () => {

    for (let path of selectedToDelete) {
        const partes = path.split("/");
        const fileName = partes.pop();

        let actualDir = dirHandle;

        // navegar a la subcarpeta correcta
        for (const p of partes) {
            actualDir = await actualDir.getDirectoryHandle(p);
        }

        try {
            await actualDir.removeEntry(fileName);
            console.log("Eliminado:", fileName);
        } catch (err) {
            console.error("Error eliminando", err);
        }
    }

    showFloatingNotif(`✔ ${selectedToDelete.length} archivos eliminados`);

    // refrescar
    filesData = [];
    await leerCarpeta(dirHandle, "");
    scanDuplicates();
});


/* =========================================================
   NOTIFICACIÓN
========================================================= */
function showFloatingNotif(msg) {
    const n = document.getElementById("notif");
    n.innerText = msg;
    n.style.display = "block";
    n.style.opacity = "1";

    setTimeout(() => n.style.opacity = "0", 1500);
    setTimeout(() => n.style.display = "none", 2200);
}

function showError(msg) {
    const n = document.getElementById("notif");
    n.innerText = "⚠ " + msg;
    n.style.background = "#b80000";
    n.style.display = "block";
    n.style.opacity = "1";

    setTimeout(()=> n.style.opacity = "0", 5500);
    setTimeout(()=> {
        n.style.display = "none";
        n.style.background = "#0a8d2a"; // restaurar color verde por si acaso
    }, 2200);
}

/* =========================================================
   OPCIONES ESPECÍFICAS DE MÚSICA
========================================================= */
async function organizarMusica() {
    if (!currentDir) return alert("❌ Selecciona primero una carpeta.");

    // Crear la carpeta destino si no existe
    const targetFolderName = "Organized_Music";
    let targetHandle;
    try {
        targetHandle = await currentDir.getDirectoryHandle(targetFolderName);
    } catch (err) {
        // Si no existe, la creamos
        targetHandle = await currentDir.getDirectoryHandle(targetFolderName, { create: true });
    }

    // Filtrar archivos de música
    const musicExtensions = [".mp3", ".wav", ".flac", ".m4a", ".ogg"];
    const musicFiles = filesData.filter(f => musicExtensions.some(ext => f.name.toLowerCase().endsWith(ext)));

    if (musicFiles.length === 0) return alert("⚠ No se encontraron archivos de música.");

    // Mover archivos a la carpeta organizada
    for (const file of musicFiles) {
        try {
            const fileData = await file.handle.getFile();
            const newFileHandle = await targetHandle.getFileHandle(file.name, { create: true });
            const writable = await newFileHandle.createWritable();
            await writable.write(fileData);
            await writable.close();

            // Opcional: eliminar archivo original
            await currentDir.removeEntry(file.name);

        } catch (err) {
            console.error("Error al mover archivo:", file.name, err);
        }
    }

    alert(`✅ Música organizada en "${targetFolderName}".`);
    // Actualizamos vista
    await mostrarContenidoDirecto(currentDir);
}

function reiniciar() {
    if (!currentDir) return alert("❌ No hay carpeta abierta.");
    filesData = [];
    selectedToDelete = [];
    document.getElementById("results").innerHTML = "";
    document.getElementById("folderPreview").innerHTML = "";
    document.getElementById("status").innerText = "Ninguna carpeta seleccionada.";
    currentDir = null;
    pathStack = [];
    updateFolderButton();
    console.log("Sistema reiniciado");
}
