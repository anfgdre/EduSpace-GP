document.addEventListener('DOMContentLoaded', async () => {
    
    // Referencias a los filtros
    const edificioSelect = document.getElementById('building-filter');
    const chkPlantaBaja = document.getElementById('chk-planta-baja');
    const chkPc = document.getElementById('chk-pc');
    const chkProyector = document.getElementById('chk-proyector');
    const salonesContainer = document.getElementById('salonesContainer');

    // 1. Cargar Edificios al inicio
    try {
        const response = await fetch('/api/edificios');
        const edificios = await response.json();

        edificios.forEach(edificio => {
            const option = document.createElement('option');
            option.value = edificio.ID_EDIFICIO;
            option.textContent = edificio.NOMBRE;
            edificioSelect.appendChild(option);
        });
    } catch (err) {
        console.error('Error al obtener los edificios:', err);
    }

    // 2. Función Principal: Cargar Salones con Filtros
    async function cargarSalonesFiltrados() {
        // Obtener valores actuales
        const edificio = edificioSelect.value;
        const plantaBaja = chkPlantaBaja.checked; // true o false
        const conPc = chkPc.checked;
        const conProyector = chkProyector.checked;

        // Construir URL con parámetros
        const queryParams = new URLSearchParams({
            edificio: edificio,
            planta_baja: plantaBaja,
            con_pc: conPc,
            con_proyector: conProyector
        });

        salonesContainer.innerHTML = '<li>Cargando...</li>';

        try {
            const response = await fetch(`/api/salones?${queryParams}`);
            const salones = await response.json();

            salonesContainer.innerHTML = ''; // Limpiar

            if (salones.length === 0) {
                salonesContainer.innerHTML = '<li>No se encontraron salones con estos filtros.</li>';
                return;
            }

            // Generar botones
            salones.forEach(salon => {
                const button = document.createElement('button');
                button.classList.add('invisibleButton');
                
                // Icono dinámico: Si tiene PC mostramos una compu, si no, un edificio
                // (Esto es solo visual, opcional)
                const icon = 'bx-code-block'; 

                button.innerHTML = `
                    <li>
                        <i class='bx ${icon}' style='color:#4daadb'></i>
                        <span class="text">
                            <h3>${salon.ID_SALON}</h3>
                            <p>Edificio: ${salon.NOMBRE_EDIFICIO}</p>
                            <p>Piso ${salon.PISO}</p>
                            <p>Capacidad: ${salon.CAPACIDAD}</p>
                        </span>
                    </li>
                `;

                button.addEventListener('click', () => {
                    // Guardar y redirigir
                    localStorage.setItem('selectedSalon', JSON.stringify(salon));
                    location.href = `reservacion-user.html`;
                    localStorage.setItem('selectedMenu', 'reservacion-user');
                });

                salonesContainer.appendChild(button);
            });

        } catch (error) {
            console.error('Error al cargar salones:', error);
            salonesContainer.innerHTML = '<li>Error de conexión.</li>';
        }
    }

    // 3. Escuchar cambios en CUALQUIER filtro
    edificioSelect.addEventListener('change', cargarSalonesFiltrados);
    chkPlantaBaja.addEventListener('change', cargarSalonesFiltrados);
    chkPc.addEventListener('change', cargarSalonesFiltrados);
    chkProyector.addEventListener('change', cargarSalonesFiltrados);

    // 4. Carga inicial
    cargarSalonesFiltrados();
});

//---------------------------------- var-search (Buscador de texto) -----------------------------------
document.addEventListener("keyup", e => {
    if (e.target.matches("#search")) {
        document.querySelectorAll('.invisibleButton').forEach(button => {
            button.textContent.toLocaleLowerCase().includes(e.target.value.toLocaleLowerCase())
                ? button.classList.remove("filter") 
                : button.classList.add("filter");
        });
    }
});