// -----------------------------------  Configuración Global --------------------------------------
const today = new Date();
let sysdate = new Date(); 
let horariosOcupados = []; // Aquí guardaremos las horas bloqueadas

// Referencias a los pickers para poder actualizarlos después
let datePickerInstance;
let timePicker1Instance;
let timePicker2Instance;

// Obtener datos del Salón y Usuario
const selectedSalonJSON = localStorage.getItem('selectedSalon');
const userJSON = localStorage.getItem('user');

if (!selectedSalonJSON || !userJSON) {
    alert("Error: No se ha seleccionado un salón o usuario.");
    location.href = 'salones-user.html';
}

const selectedSalon = JSON.parse(selectedSalonJSON);
const user = JSON.parse(userJSON);


// -----------------------------------  Funciones Auxiliares --------------------------------------

// Función para convertir "10:30:00" a minutos totales (ej: 630) para comparar fácil
function timeToMinutes(timeStr) {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
}

// Función que consulta al servidor los horarios ocupados
async function actualizarHorariosOcupados(fechaSeleccionada) {
    // Formato fecha YYYY-MM-DD para la BD
    // flatpickr devuelve objetos Date, los formateamos
    const year = fechaSeleccionada.getFullYear();
    const month = String(fechaSeleccionada.getMonth() + 1).padStart(2, '0');
    const day = String(fechaSeleccionada.getDate()).padStart(2, '0');
    const fechaSQL = `${year}-${month}-${day}`;

    try {
        const response = await fetch(`/api/reservas/ocupadas?id_salon=${selectedSalon.ID_SALON}&fecha=${fechaSQL}`);
        const data = await response.json();
        
        // Guardamos los rangos ocupados en memoria
        horariosOcupados = data.map(reserva => ({
            inicio: timeToMinutes(reserva.HORARIO_ENTRADA),
            fin: timeToMinutes(reserva.HORARIO_SALIDA)
        }));

        console.log("Horarios ocupados cargados:", horariosOcupados);
        
        // Forzamos a los relojes a redibujarse con las nuevas restricciones
        timePicker1Instance.redraw();
        timePicker2Instance.redraw();

    } catch (error) {
        console.error("Error cargando disponibilidad:", error);
    }
}

// Función de bloqueo para Flatpickr (se ejecuta para cada minuto del reloj)
function deshabilitarHoras(date) {
    // 'date' es un objeto Date con la hora que Flatpickr quiere mostrar
    const minutosActuales = date.getHours() * 60 + date.getMinutes();

    // Revisamos si estos minutos caen dentro de algún rango ocupado
    for (let rango of horariosOcupados) {
        // Bloqueamos si está ENTRE el inicio y el fin de una reserva
        // Nota: Permitimos que una reserva empiece justo cuando termina otra (>= y <)
        if (minutosActuales >= rango.inicio && minutosActuales < rango.fin) {
            return true; // true significa "deshabilitar esta hora"
        }
    }
    return false; // false significa "disponible"
}


// -----------------------------------  Inicialización de Flatpickr --------------------------------------

// 1. Calendario de Fecha
datePickerInstance = flatpickr("#date-picker", {
    dateFormat: "d-m-Y",
    minDate: "today",
    disable: [
        function (date) {
            return date.getDay() === 0 || date.getDay() === 6; // Sin fines de semana
        }
    ],
    onChange: function(selectedDates, dateStr, instance) {
        if (selectedDates.length > 0) {
            // Cuando elige fecha, buscamos disponibilidad
            actualizarHorariosOcupados(selectedDates[0]);
            // Limpiamos las horas seleccionadas para evitar conflictos
            timePicker1Instance.clear();
            timePicker2Instance.clear();
        }
    }
});

// 2. Hora Inicio
timePicker1Instance = flatpickr("#time-picker-1", {
    enableTime: true,
    noCalendar: true,
    dateFormat: "h:i K",
    minTime: "07:00",
    maxTime: "19:00",
    minuteIncrement: 30,
    disable: [deshabilitarHoras], // ¡Aquí aplicamos el filtro visual!
    onChange: function (selectedDates, dateStr, instance) {
        // Validar lógica de fin > inicio
        const startTime = selectedDates[0];
        if (startTime) {
            const minEndTime = new Date(startTime);
            minEndTime.setMinutes(minEndTime.getMinutes() + 30);
            
            // Actualizar mínimo del reloj 2
            timePicker2Instance.set("minTime", minEndTime.toTimeString().substring(0, 5));
        }
    }
});

// 3. Hora Fin
timePicker2Instance = flatpickr("#time-picker-2", {
    enableTime: true,
    noCalendar: true,
    dateFormat: "h:i K",
    minTime: "07:30",
    maxTime: "19:30",
    minuteIncrement: 30,
    disable: [deshabilitarHoras], // ¡También aplicamos el filtro aquí!
    onChange: function (selectedDates, dateStr, instance) {
        const endTime = selectedDates[0];
        const startTime = timePicker1Instance.selectedDates[0];

        if (endTime && startTime) {
            if (endTime <= startTime) {
                alert("La hora de salida debe ser después de la entrada");
                instance.clear();
            }
        }
    }
});


// -----------------------------------  Lógica de la Interfaz --------------------------------------

document.addEventListener('DOMContentLoaded', async () => {
    
    // 1. Mostrar información del Salón Seleccionado (Visual Card)
    const salonesContainer = document.getElementById('salonesContainer-res');
    
    // Traemos los equipos del salón para mostrarlos
    try {
        const response = await fetch(`/obtenerEquiposSalon/${selectedSalon.ID_SALON}`);
        const equipos = await response.json();
        
        let equiposHTML = '';
        if (equipos.length > 0) {
            equipos.forEach(item => {
                equiposHTML += `<p style="margin:5px 0; font-size:0.9rem;"><strong>${item.cantidad}</strong> ${item.TIPO}</p>`;
            });
        } else {
            equiposHTML = '<p style="color:#888;">Sin equipamiento especial</p>';
        }

        // Inyectamos el HTML de la tarjeta (usando el estilo nuevo)
        salonesContainer.innerHTML = `
            <div class="invisibleButton">
                <li>
                    <i class='bx bx-code-block'></i>
                    <span class="text">
                        <h3>${selectedSalon.ID_SALON}</h3>
                        <p style="margin-bottom: 10px;">${selectedSalon.NOMBRE_EDIFICIO} - Piso ${selectedSalon.PISO}</p>
                        <div style="background: #f4f4f4; padding: 10px; border-radius: 10px; width: 100%;">
                            ${equiposHTML}
                        </div>
                    </span>
                </li>
            </div>
        `;
    } catch (error) {
        console.error('Error al cargar info del salón:', error);
    }


    // 2. Botón Reservar
    const reservarBtn = document.getElementById('reservarBtn');
    
    reservarBtn.addEventListener('click', () => {
        // Validaciones básicas
        const fecha = document.getElementById('date-picker').value;
        const asunto = document.getElementById('asunto-inp').value.trim();
        const horaInicio = document.getElementById('time-picker-1').value;
        const horaFin = document.getElementById('time-picker-2').value;

        if (!fecha || !asunto || !horaInicio || !horaFin) {
            alert("Por favor, completa todos los campos.");
            return;
        }

        const reservationData = {
            id_salon: selectedSalon.ID_SALON,
            id_responsable: user.ID_RESPONSABLE,
            fecha: fecha, // El backend espera DD-MM-YYYY o lo formatea allá
            horario_entrada: horaInicio,
            horario_salida: horaFin,
            asunto: asunto
        };

        // Enviar al backend
        fetch('/reservar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(reservationData),
        })
        .then(response => {
            if (!response.ok) {
                return response.json().then(err => { throw new Error(err.message); });
            }
            return response.text();
        })
        .then(message => {
            alert("¡Reservación exitosa!");
            // Redirigir a mis reservaciones
            location.href = 'reservaciones-dashboard.html'; 
            localStorage.setItem('selectedMenu', 'reservaciones-dashboard');
        })
        .catch(error => {
            console.error('Error:', error);
            alert('No se pudo reservar: ' + error.message);
        });
    });

    // 3. Botón Cambiar Salón
    document.getElementById('seleccionarBtn').addEventListener('click', () => {
        location.href = `salones-user.html`;
        localStorage.setItem('selectedMenu', 'salones-user');
    });
});
