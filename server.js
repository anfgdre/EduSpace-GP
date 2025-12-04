const express = require('express');
const path = require('path');
const mysql = require('mysql2');
const cors = require('cors');
//const bodyParser = require('body-parser');
const app = express();

app.use(cors());

// Servir archivos estáticos desde la carpeta 'public'
app.use(express.static(path.join(__dirname, 'public')));

//app.use(bodyParser.json()); // Para leer datos en formato JSON
//app.use(bodyParser.urlencoded({ extended: true })); // Para leer datos de formularios
app.use(express.json()); // Para leer datos JSON
app.use(express.urlencoded({ extended: true })); // Para leer datos de formularios codificados en URL
// Configuración de conexión a la base de datos
const connection = mysql.createConnection({
  host: 'localhost',
  user: 'root',
  password: 'ORCL',
  database: 'proyecto_is'
});

// Probar la conexión
connection.connect(err => {
  if (err) {
    console.error('Error al conectar a la base de datos:', err);
  } else {
    console.log('Conexión exitosa a la base de datos');
  }
});


app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});


// Ruta para manejar el login
app.post('/login', (req, res) => {
  const { username, password } = req.body;

  const query = `
    SELECT * FROM RESPONSABLES 
    WHERE ID_RESPONSABLE = ? AND PASSWORD = ?;
  `;

  connection.query(query, [username, password], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: 'Error interno del servidor' });
    }

    console.log(results)
    if (results.length > 0) {
      const { PASSWORD, ...userWithoutPassword } = results[0]; // Excluir la contraseña
      res.json({ success: true, user: userWithoutPassword }); // Enviar el

    } else {
      res.json({ success: false, message: 'Credenciales incorrectas' });
    }
  });
});

// 1. API para la tabla RESPONSABLES (Modificado para no enviar contraseñas)
app.get('/api/responsables', (req, res) => {
  // Seleccionamos solo los campos que nos interesan
  const query = 'SELECT ID_RESPONSABLE, NOMBRE, ROL FROM RESPONSABLES';
  connection.query(query, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});

// 2. API para la tabla EDIFICIOS
app.get('/api/edificios', (req, res) => {
  const query = 'SELECT * FROM EDIFICIOS';
  connection.query(query, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});


// 3 API para la tabla SALONES (con filtro por edificio)
app.get('/api/salones', (req, res) => {
  var { edificio } = req.query;

  // Si 'edificio' existe, filtramos por él. Si no, devolvemos todos los salones.
  const query = edificio ?
    `SELECT s.*, e.NOMBRE as NOMBRE_EDIFICIO FROM SALONES s JOIN EDIFICIOS e ON s.ID_EDIFICIO = e.ID_EDIFICIO WHERE s.ID_EDIFICIO = ?` :
    `SELECT s.*, e.NOMBRE as NOMBRE_EDIFICIO FROM SALONES s JOIN EDIFICIOS e ON s.ID_EDIFICIO = e.ID_EDIFICIO`;

  connection.query(query, [edificio], (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});

// 6. API para la tabla RESERVACIONES
app.get('/api/reservaciones', (req, res) => {
  const query = 'SELECT * FROM RESERVACIONES';
  connection.query(query, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});


// API para obtener los equipos del salón
app.get('/obtenerEquiposSalon/:id_salon', (req, res) => {
  const idSalon = req.params.id_salon; // Obtener el ID_SALON del parámetro de la URL

  const query = `
      SELECT TIPO, COUNT(TIPO) AS cantidad
      FROM EQUIPOS 
      JOIN SALON_EQUIPOS USING(ID_EQUIPO)
      WHERE ID_SALON = ?
      GROUP BY TIPO;
  `;

  // Ejecutar la consulta pasando el ID_SALON como parámetro
  connection.query(query, [idSalon], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).send('Error en la consulta');
    }

    // Enviar los resultados al frontend en formato JSON
    res.json(results);
  });
});

// ----------------------- Insert a reservacoines ----------------------------------------


app.post('/reservar', (req, res) => {
  const { id_salon, id_responsable, fecha, horario_entrada, horario_salida, asunto } = req.body;

  // Convertir las fechas a formato adecuado
  const formattedFecha = formatDate(fecha); // Asegúrate de que la fecha esté en formato YYYY-MM-DD
  const formattedHorarioEntrada = formatTime(horario_entrada); // Asegúrate de que la hora esté en formato HH:MM:SS
  const formattedHorarioSalida = formatTime(horario_salida); // Asegúrate de que la hora esté en formato HH:MM:SS

  // Consulta para verificar si hay superposición de fechas
  const queryCheckOverlap = `
    SELECT * FROM RESERVACIONES
WHERE SALON = ?
AND STATUS = 'Pendiente'
AND (
  (FECHA = ?)
  AND (
    (HORARIO_ENTRADA < ? AND HORARIO_SALIDA > ?)
  )
);

  `;

  connection.query(queryCheckOverlap, [id_salon, formattedFecha, formattedHorarioSalida, formattedHorarioEntrada,], (err, results) => {
    if (err) {
      console.error('Error al verificar la superposición:', err);
      return res.status(500).json({ message: 'Error en la verificación de superposición' });
    }
 
    console.log("numero de datos: "+results.length)

    if (results.length > 0) {
      return res.status(400).json({ message: 'Ya existe una reservación pendiente en este horario.' });
    }
    console.log("entro al query de reservar")
    // Si no hay superposición, proceder a insertar la nueva reservación
    const queryInsert = `
      INSERT INTO RESERVACIONES (SALON, ID_RESPONSABLE, FECHA, HORARIO_ENTRADA, HORARIO_SALIDA, ASUNTO, STATUS)
      VALUES (?, ?, ?, ?, ?, ?, 'Pendiente');
    `;

    connection.query(queryInsert, [id_salon, id_responsable, formattedFecha, formattedHorarioEntrada, formattedHorarioSalida, asunto], (err, results) => {
      
      console.log("Reservacoin: ")
      console.log(results)
      if (err) {
        console.error('Error al insertar la reservación:', err);
        return res.status(500).json({ message: 'Error al insertar la reservación en la base de datos', error: err.message });
      }

      res.status(200).send('Reservación realizada con éxito');
    });
  });
});

// Función para formatear la fecha
function formatDate(dateString) {
  const [day, month, year] = dateString.split('-');
  return `${year}-${month}-${day}`;
}

// Función para formatear la hora (asegúrate de que la hora esté en formato HH:MM:SS)
function formatTime(timeString) {
  const [time, modifier] = timeString.split(' ');
  let [hours, minutes] = time.split(':');

  if (modifier === 'PM' && hours !== '12') {
    hours = parseInt(hours, 10) + 12; // Convierte la hora PM a formato 24 horas
  } else if (modifier === 'AM' && hours === '12') {
    hours = '00'; // Maneja el caso de las 12 AM
  }

  return `${hours}:${minutes}:00`; // Asegúrate de agregar los segundos
}

//----------------- tabla de reservas ------------------------
/*
app.get('/api/reservas', (req, res) => {
  const { id_responsable } = req.query;

  if (!id_responsable) {
    return res.status(400).send('El parámetro id_responsable es requerido');
  }

  const query = `
    SELECT ID_RESERVACION, SALON, NOMBRE AS EDIFICIO, FECHA, HORARIO_ENTRADA, 
           HORARIO_SALIDA, ASUNTO, STATUS 
    FROM RESERVACIONES re 
    JOIN SALONES sa ON sa.ID_SALON = re.SALON 
    JOIN EDIFICIOS USING(ID_EDIFICIO) 
    WHERE ID_RESPONSABLE = ?
    ORDER BY ID_RESERVACION ASC`;

  connection.query(query, [id_responsable], (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});
*/
app.get('/api/reservas', (req, res) => {
  const { id_responsable, status, salon, edificio } = req.query;

  // Validar que id_responsable esté presente
  if (!id_responsable) {
    return res.status(400).json({ error: 'El parámetro id_responsable es requerido' });
  }

  // Construir la consulta SQL base
  let query = `
    SELECT 
      ID_RESERVACION,
      re.SALON,
      ed.NOMBRE AS EDIFICIO,
      FECHA,
      HORARIO_ENTRADA,
      HORARIO_SALIDA,
      ASUNTO,
      STATUS
    FROM RESERVACIONES re 
    JOIN SALONES sa ON sa.ID_SALON = re.SALON 
    JOIN EDIFICIOS ed ON ed.ID_EDIFICIO = sa.ID_EDIFICIO
    WHERE ID_RESPONSABLE = ?`;

  // Agregar los filtros si están presentes
  const params = [id_responsable];
  
  if (status) {
    query += ' AND STATUS = ?';
    params.push(status);
  }

  if (salon) {
    query += ' AND re.SALON = ?';
    params.push(salon);
  }

  if (edificio) {
    query += ' AND ed.NOMBRE = ?';
    params.push(edificio);
  }

  // Ordenar los resultados por fecha y hora
  query += ' ORDER BY FECHA DESC, HORARIO_ENTRADA ASC';

  console.log('Query:', query);
  console.log('Params:', params);

  // Ejecutar la consulta
  connection.query(query, params, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      return res.status(500).json({ error: 'Error en la base de datos' });
    }
    console.log('Resultados:', results);
    res.json(results);
  });
});


// ====================  Update de reservas ==================================
app.put('/api/reservas/:id/completar', (req, res) => {
  const { id } = req.params; // ID de la reserva

  // Consulta SQL para actualizar el status
  const query = 'UPDATE RESERVACIONES SET STATUS = ? WHERE ID_RESERVACION = ?';
  const params = ['completada', id];

  connection.query(query, params, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else if (results.affectedRows === 0) {
      res.status(404).send('Reserva no encontrada');
    } else {
      res.json({ message: 'Reserva completada exitosamente' });
    }
  });
});

// ==================== Borrado de reservas ==================================

app.delete('/api/reservas/:id', (req, res) => {
  const { id } = req.params; // ID de la reserva

  // Consulta SQL para eliminar la reserva
  const query = 'DELETE FROM RESERVACIONES WHERE ID_RESERVACION = ?';
  const params = [id];

  connection.query(query, params, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else if (results.affectedRows === 0) {
      res.status(404).send('Reserva no encontrada');
    } else {
      res.json({ message: 'Reserva eliminada exitosamente' });
    }
  });
});

// Endpoint para verificar la contraseña
app.post('/verificar-password', (req, res) => {
  const { id_responsable, password } = req.body;

  const query = `
    SELECT * FROM RESPONSABLES 
    WHERE ID_RESPONSABLE = ? AND PASSWORD = ?;
  `;

  connection.query(query, [id_responsable, password], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ success: false, message: 'Error interno del servidor' });
    }

    res.json({ success: results.length > 0 });
  });
});

// Configurar el puerto del servidor
const port = 5000;
app.listen(port, () => {
  console.log(`Servidor corriendo en http://localhost:${port}`);
});


// 1. OBTENER todos los equipos maestros (para la lista de tipos)
//    (Modifiqué /api/equipos para que también agrupe y cuente)
app.get('/api/equipos', (req, res) => {
  const query = `
    SELECT TIPO, COUNT(ID_EQUIPO) as CANTIDAD 
    FROM EQUIPOS 
    GROUP BY TIPO
    ORDER BY TIPO;
  `;
  connection.query(query, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});

// 2. OBTENER los equipos específicos de UN salón
//    (Tu /api/salon_equipos actual no filtra por salón, lo modificamos)
app.get('/api/salon_equipos', (req, res) => {
  const { id_salon } = req.query;

  let query = `
    SELECT se.ID_SALON, se.ID_EQUIPO, e.TIPO 
    FROM SALON_EQUIPOS se
    JOIN EQUIPOS e ON se.ID_EQUIPO = e.ID_EQUIPO
  `;
  
  // Si se provee un id_salon, filtra por él
  if (id_salon) {
    query += ' WHERE se.ID_SALON = ?';
  }

  connection.query(query, [id_salon], (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});


// 3. AGREGAR un nuevo equipo a la tabla maestra (EQUIPOS)
app.post('/api/equipos', (req, res) => {
  const { id_equipo, tipo } = req.body;

  if (!id_equipo || !tipo) {
    return res.status(400).json({ message: 'Se requieren id_equipo y tipo.' });
  }

  const query = 'INSERT INTO EQUIPOS (ID_EQUIPO, TIPO) VALUES (?, ?)';
  
  connection.query(query, [id_equipo, tipo], (err, results) => {
    if (err) {
      console.error('Error al insertar equipo:', err);
      // Manejar error de ID duplicado
      if (err.code === 'ER_DUP_ENTRY') {
           return res.status(409).json({ message: 'Error: El ID de equipo ya existe.' });
      }
      return res.status(500).json({ message: 'Error en la base de datos.' });
    }
    res.status(201).json({ message: 'Equipo agregado exitosamente', id_equipo, tipo });
  });
});


// 5. QUITAR un equipo de un salón (CON AUDITORÍA)
app.delete('/api/salon_equipos', (req, res) => {
    const { id_salon, id_equipo, id_admin } = req.body; // <--- Agregamos id_admin

    if (!id_salon || !id_equipo) return res.status(400).json({ message: 'Faltan datos.' });

    const query = 'DELETE FROM SALON_EQUIPOS WHERE ID_SALON = ? AND ID_EQUIPO = ?';

    connection.query(query, [id_salon, id_equipo], (err, results) => {
        if (err) {
            console.error('Error al quitar:', err);
            return res.status(500).json({ message: 'Error BD.' });
        }
        if (results.affectedRows === 0) return res.status(404).json({ message: 'No encontrado.' });

        // --- AUDITORÍA: Guardamos el log ---
        const logQuery = 'INSERT INTO BITACORA_MOVIMIENTOS (ID_EQUIPO, ID_SALON, ACCION, ID_ADMIN) VALUES (?, ?, "RETIRO", ?)';
        connection.query(logQuery, [id_equipo, id_salon, id_admin || 'SISTEMA'], (logErr) => {
            if (logErr) console.error('Error guardando log:', logErr);
        });
        // -----------------------------------

        res.status(200).json({ message: 'Equipo quitado exitosamente' });
    });
});

// ==========================================================
// === ENDPOINTS PARA GESTIÓN DE SALONES (ADMIN) ===
// ==========================================================

// 1. CREAR un nuevo salón (POST)
app.post('/api/salones', (req, res) => {
    const { id_salon, id_edificio, piso, capacidad } = req.body;

    if (!id_salon || !id_edificio || !piso || !capacidad) {
        return res.status(400).json({ message: 'Todos los campos son requeridos.' });
    }

    const query = 'INSERT INTO SALONES (ID_SALON, ID_EDIFICIO, PISO, CAPACIDAD) VALUES (?, ?, ?, ?)';
    
    connection.query(query, [id_salon, id_edificio, piso, capacidad], (err, results) => {
        if (err) {
            console.error('Error al insertar salón:', err);
            if (err.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ message: 'Error: El ID del salón ya existe.' });
            }
            if (err.code === 'ER_NO_REFERENCED_ROW_2') {
                return res.status(404).json({ message: 'Error: El ID de edificio no existe.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.status(201).json({ message: 'Salón creado exitosamente', id_salon });
    });
});

// 2. ACTUALIZAR un salón existente (PUT)
// Usamos el ID de la URL (params) para saber cuál editar
app.put('/api/salones/:id_salon', (req, res) => {
    const { id_salon } = req.params;
    const { id_edificio, piso, capacidad } = req.body; // El ID_SALON no se puede cambiar

    if (!id_edificio || !piso || !capacidad) {
        return res.status(400).json({ message: 'Todos los campos (edificio, piso, capacidad) son requeridos.' });
    }

    const query = 'UPDATE SALONES SET ID_EDIFICIO = ?, PISO = ?, CAPACIDAD = ? WHERE ID_SALON = ?';
    
    connection.query(query, [id_edificio, piso, capacidad, id_salon], (err, results) => {
        if (err) {
            console.error('Error al actualizar salón:', err);
            if (err.code === 'ER_NO_REFERENCED_ROW_2') {
                return res.status(404).json({ message: 'Error: El ID de edificio no existe.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        if (results.affectedRows === 0) {
            return res.status(404).json({ message: 'No se encontró un salón con ese ID.' });
        }
        res.status(200).json({ message: 'Salón actualizado exitosamente' });
    });
});

// 3. ELIMINAR un salón (DELETE)
app.delete('/api/salones/:id_salon', (req, res) => {
    const { id_salon } = req.params;

    const query = 'DELETE FROM SALONES WHERE ID_SALON = ?';
    
    connection.query(query, [id_salon], (err, results) => {
        if (err) {
            console.error('Error al eliminar salón:', err);
             // Error si el salón tiene reservas o equipos asignados
            if (err.code === 'ER_ROW_IS_REFERENCED_2') {
                 return res.status(409).json({ message: 'Error: No se puede eliminar el salón porque tiene equipos o reservaciones asignadas.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        if (results.affectedRows === 0) {
            return res.status(404).json({ message: 'No se encontró un salón con ese ID.' });
        }
        res.status(200).json({ message: 'Salón eliminado exitosamente' });
    });
});

// ==========================================================
// === ENDPOINTS PARA GESTIÓN DE USUARIOS (ADMIN) ===
// ==========================================================

// 1. CREAR un nuevo usuario (POST)
app.post('/api/responsables', (req, res) => {
    const { id_responsable, password, nombre, rol } = req.body;

    if (!id_responsable || !password || !nombre || !rol) {
        return res.status(400).json({ message: 'Todos los campos son requeridos.' });
    }
    
    // NOTA: En un proyecto real, la contraseña debería ser "hasheada" aquí.
    // Por consistencia con tu login, la guardamos como texto plano.

    const query = 'INSERT INTO RESPONSABLES (ID_RESPONSABLE, PASSWORD, NOMBRE, ROL) VALUES (?, ?, ?, ?)';
    
    connection.query(query, [id_responsable, password, nombre, rol], (err, results) => {
        if (err) {
            console.error('Error al insertar usuario:', err);
            if (err.code === 'ER_DUP_ENTRY') {
                return res.status(409).json({ message: 'Error: Ese ID de responsable ya existe.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.status(201).json({ message: 'Usuario creado exitosamente', id_responsable });
    });
});

// 2. ACTUALIZAR un usuario (PUT)
app.put('/api/responsables/:id', (req, res) => {
    const { id } = req.params;
    const { nombre, rol, password } = req.body; // Se puede actualizar nombre, rol y contraseña

    if (!nombre || !rol) {
        return res.status(400).json({ message: 'Los campos Nombre y Rol son requeridos.' });
    }

    let query = '';
    let params = [];

    // Si el admin envía una nueva contraseña, la actualizamos.
    // Si el campo 'password' viene vacío, no la actualizamos.
    if (password) {
        query = 'UPDATE RESPONSABLES SET NOMBRE = ?, ROL = ?, PASSWORD = ? WHERE ID_RESPONSABLE = ?';
        params = [nombre, rol, password, id];
    } else {
        query = 'UPDATE RESPONSABLES SET NOMBRE = ?, ROL = ? WHERE ID_RESPONSABLE = ?';
        params = [nombre, rol, id];
    }

    connection.query(query, params, (err, results) => {
        if (err) {
            console.error('Error al actualizar usuario:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        if (results.affectedRows === 0) {
            return res.status(404).json({ message: 'No se encontró un usuario con ese ID.' });
        }
        res.status(200).json({ message: 'Usuario actualizado exitosamente' });
    });
});

// 3. ELIMINAR un usuario (DELETE)
app.delete('/api/responsables/:id', (req, res) => {
    const { id } = req.params;

    const query = 'DELETE FROM RESPONSABLES WHERE ID_RESPONSABLE = ?';
    
    connection.query(query, [id], (err, results) => {
        if (err) {
            console.error('Error al eliminar usuario:', err);
             // Error si el usuario tiene reservaciones
            if (err.code === 'ER_ROW_IS_REFERENCED_2') {
                 return res.status(409).json({ message: 'Error: No se puede eliminar el usuario porque tiene reservaciones asociadas.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        if (results.affectedRows === 0) {
            return res.status(404).json({ message: 'No se encontró un usuario con ese ID.' });
        }
        res.status(200).json({ message: 'Usuario eliminado exitosamente' });
    });
});

// ==========================================================
// === ENDPOINTS PARA GESTIÓN DE RESERVAS (ADMIN) ===
// ==========================================================

app.get('/api/admin/reservas', (req, res) => {
  // Nota: No requerimos id_responsable. Leemos los filtros.
  const { status, salon, edificio } = req.query;

  // Construir la consulta SQL base
  let query = `
    SELECT 
      re.ID_RESERVACION,
      re.SALON,
      ed.NOMBRE AS EDIFICIO,
      resp.NOMBRE AS NOMBRE_RESPONSABLE, -- ¡Agregamos el nombre!
      re.ID_RESPONSABLE,
      re.FECHA,
      re.HORARIO_ENTRADA,
      re.HORARIO_SALIDA,
      re.ASUNTO,
      re.STATUS
    FROM RESERVACIONES re
    JOIN SALONES sa ON sa.ID_SALON = re.SALON 
    JOIN EDIFICIOS ed ON ed.ID_EDIFICIO = sa.ID_EDIFICIO
    JOIN RESPONSABLES resp ON resp.ID_RESPONSABLE = re.ID_RESPONSABLE -- ¡Unimos con Responsables!
    WHERE 1=1`; // Empezamos con una condición verdadera para anidar filtros

  const params = [];
  
  if (status) {
    query += ' AND re.STATUS = ?';
    params.push(status);
  }

  if (salon) {
    query += ' AND re.SALON = ?';
    params.push(salon);
  }

  if (edificio) {
    query += ' AND ed.NOMBRE = ?';
    params.push(edificio);
  }

  query += ' ORDER BY re.FECHA DESC, re.HORARIO_ENTRADA ASC';

  // Ejecutar la consulta
  connection.query(query, params, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta (admin):', err);
      return res.status(500).json({ error: 'Error en la base de datos' });
    }
    res.json(results);
  });
});

// ==========================================================
// ===         ENDPOINTS PARA REPORTES (ADMIN)          ===
// ==========================================================

// Reporte 1: Conteo de uso de salones por rango de fecha
app.get('/api/reportes/uso-salones', (req, res) => {
    const { inicio, fin } = req.query;

    if (!inicio || !fin) {
        return res.status(400).json({ message: 'Se requieren fechas de inicio y fin.' });
    }

    const query = `
        SELECT 
            re.SALON, 
            ed.NOMBRE AS EDIFICIO, 
            COUNT(re.ID_RESERVACION) AS VECES_USADO
        FROM RESERVACIONES re
        JOIN SALONES sa ON re.SALON = sa.ID_SALON
        JOIN EDIFICIOS ed ON sa.ID_EDIFICIO = ed.ID_EDIFICIO
        WHERE re.FECHA BETWEEN ? AND ?
        GROUP BY re.SALON, ed.NOMBRE
        ORDER BY VECES_USADO DESC;
    `;
    
    connection.query(query, [inicio, fin], (err, results) => {
        if (err) {
            console.error('Error en reporte uso-salones:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.json(results);
    });
});

// Reporte 2: Conteo de reservas por usuario por rango de fecha
app.get('/api/reportes/reservas-por-usuario', (req, res) => {
    const { inicio, fin } = req.query;

    if (!inicio || !fin) {
        return res.status(400).json({ message: 'Se requieren fechas de inicio y fin.' });
    }

    const query = `
        SELECT 
            resp.NOMBRE,
            re.ID_RESPONSABLE,
            COUNT(re.ID_RESERVACION) AS TOTAL_RESERVAS
        FROM RESERVACIONES re
        JOIN RESPONSABLES resp ON re.ID_RESPONSABLE = resp.ID_RESPONSABLE
        WHERE re.FECHA BETWEEN ? AND ?
        GROUP BY resp.NOMBRE, re.ID_RESPONSABLE
        ORDER BY TOTAL_RESERVAS DESC;
    `;
    
    connection.query(query, [inicio, fin], (err, results) => {
        if (err) {
            console.error('Error en reporte por-usuario:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.json(results);
    });
});

// ==========================================================
// ===     ENDPOINTS PARA EL DASHBOARD (ADMIN)          ===
// ==========================================================

// Endpoint 1: Para las tarjetas de estadísticas (Conteos)
app.get('/api/admin/dashboard-stats', (req, res) => {
    let stats = {};
    
    // 1. Contar Reservas
    connection.query('SELECT COUNT(*) as total FROM RESERVACIONES', (err, results) => {
        if (err) {
            console.error('Error al contar reservas:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        stats.totalReservas = results[0].total;

        // 2. Contar Usuarios
        connection.query('SELECT COUNT(*) as total FROM RESPONSABLES', (err, results) => {
            if (err) {
                console.error('Error al contar responsables:', err);
                return res.status(500).json({ message: 'Error en la base de datos.' });
            }
            stats.totalUsuarios = results[0].total;

            // 3. Contar Salones
            connection.query('SELECT COUNT(*) as total FROM SALONES', (err, results) => {
                if (err) {
                    console.error('Error al contar salones:', err);
                    return res.status(500).json({ message: 'Error en la base de datos.' });
                }
                stats.totalSalones = results[0].total;
                
                // Enviar el objeto de estadísticas completo
                res.json(stats);
            });
        });
    });
});

// Endpoint 2: Para la tabla de "Reservas Recientes"
app.get('/api/admin/reservas-recientes', (req, res) => {
    const query = `
        SELECT 
            resp.NOMBRE AS NOMBRE_RESPONSABLE,
            re.FECHA,
            re.SALON,
            re.STATUS
        FROM RESERVACIONES re
        JOIN RESPONSABLES resp ON re.ID_RESPONSABLE = resp.ID_RESPONSABLE
        ORDER BY re.FECHA DESC, re.HORARIO_ENTRADA DESC
        LIMIT 5;
    `;
    
    connection.query(query, (err, results) => {
        if (err) {
            console.error('Error en reporte reservas-recientes:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.json(results);
    });
});

// BORRAR un equipo del inventario maestro (DELETE)
app.delete('/api/equipos/:id', (req, res) => {
    const { id } = req.params;

    const query = 'DELETE FROM EQUIPOS WHERE ID_EQUIPO = ?';

    connection.query(query, [id], (err, results) => {
        if (err) {
            console.error('Error al eliminar equipo:', err);
            // Si el equipo está asignado a un salón, MySQL dará error por la llave foránea
            if (err.code === 'ER_ROW_IS_REFERENCED_2') {
                return res.status(409).json({ message: 'No se puede borrar: Este equipo está asignado a un salón. Quítelo del salón primero.' });
            }
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        if (results.affectedRows === 0) {
            return res.status(404).json({ message: 'No se encontró ese ID de equipo.' });
        }
        res.status(200).json({ message: 'Equipo eliminado del inventario.' });
    });
});

// Endpoint para obtener el inventario detallado (con ubicación)
app.get('/api/admin/inventario-completo', (req, res) => {
    const { tipo } = req.query;

    let query = `
        SELECT e.ID_EQUIPO, e.TIPO, se.ID_SALON 
        FROM EQUIPOS e
        LEFT JOIN SALON_EQUIPOS se ON e.ID_EQUIPO = se.ID_EQUIPO
    `;
    
    const params = [];

    if (tipo && tipo !== '') {
        query += ' WHERE e.TIPO = ?';
        params.push(tipo);
    }

    query += ' ORDER BY e.TIPO, e.ID_EQUIPO';

    connection.query(query, params, (err, results) => {
        if (err) {
            console.error('Error en inventario completo:', err);
            return res.status(500).json({ message: 'Error en la base de datos.' });
        }
        res.json(results);
    });
});

// Reporte 3: Historial Detallado de Reservas (CORREGIDO)
app.get('/api/reportes/historial-detallado', (req, res) => {
    const { inicio, fin } = req.query;

    if (!inicio || !fin) {
        return res.status(400).json({ message: 'Se requieren fechas de inicio y fin.' });
    }

    const query = `
        SELECT 
            re.ID_RESERVACION,
            resp.NOMBRE AS USUARIO,
            re.SALON,
            ed.NOMBRE AS EDIFICIO,
            DATE_FORMAT(re.FECHA, '%Y-%m-%d') as FECHA,
            re.HORARIO_ENTRADA,
            re.HORARIO_SALIDA,
            TIMEDIFF(re.HORARIO_SALIDA, re.HORARIO_ENTRADA) as DURACION,
            re.ASUNTO,
            re.STATUS,
            -- Aquí usamos la tabla pre-calculada (eq) para mostrar el equipo
            IFNULL(eq.EQUIPAMIENTO, 'Sin equipo asignado') as EQUIPAMIENTO_ACTUAL
        FROM RESERVACIONES re
        JOIN RESPONSABLES resp ON re.ID_RESPONSABLE = resp.ID_RESPONSABLE
        JOIN SALONES sa ON re.SALON = sa.ID_SALON
        JOIN EDIFICIOS ed ON sa.ID_EDIFICIO = ed.ID_EDIFICIO
        -- Hacemos un LEFT JOIN con una subconsulta que agrupa los equipos por salón primero
        LEFT JOIN (
            SELECT 
                ID_SALON, 
                GROUP_CONCAT(CONCAT(TIPO, ': ', CANTIDAD) SEPARATOR ', ') as EQUIPAMIENTO
            FROM (
                SELECT se.ID_SALON, e.TIPO, COUNT(*) as CANTIDAD
                FROM SALON_EQUIPOS se
                JOIN EQUIPOS e ON se.ID_EQUIPO = e.ID_EQUIPO
                GROUP BY se.ID_SALON, e.TIPO
            ) as conteos
            GROUP BY ID_SALON
        ) as eq ON re.SALON = eq.ID_SALON
        WHERE re.FECHA BETWEEN ? AND ?
        ORDER BY re.FECHA DESC, re.HORARIO_ENTRADA DESC;
    `;
    
    connection.query(query, [inicio, fin], (err, results) => {
        if (err) {
            console.error('Error en reporte detallado:', err); // Mira aquí en la terminal si vuelve a fallar
            return res.status(500).json({ message: 'Error en la base de datos: ' + err.message });
        }
        res.json(results);
    });
});

// 4. ASIGNAR un equipo a un salón (CON AUDITORÍA)
app.post('/api/salon_equipos', (req, res) => {
    const { id_salon, id_equipo, id_admin } = req.body; // <--- Agregamos id_admin

    if (!id_salon || !id_equipo) {
        return res.status(400).json({ message: 'Faltan datos.' });
    }

    const query = 'INSERT INTO SALON_EQUIPOS (ID_SALON, ID_EQUIPO) VALUES (?, ?)';

    connection.query(query, [id_salon, id_equipo], (err, results) => {
        if (err) {
            console.error('Error al asignar:', err);
            if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'Equipo ya asignado.' });
            return res.status(500).json({ message: 'Error BD.' });
        }

        // --- AUDITORÍA: Guardamos el log ---
        const logQuery = 'INSERT INTO BITACORA_MOVIMIENTOS (ID_EQUIPO, ID_SALON, ACCION, ID_ADMIN) VALUES (?, ?, "ASIGNACION", ?)';
        // Si no se envió admin, ponemos 'SISTEMA'
        connection.query(logQuery, [id_equipo, id_salon, id_admin || 'SISTEMA'], (logErr) => {
            if (logErr) console.error('Error guardando log:', logErr);
        });
        // -----------------------------------

        res.status(201).json({ message: 'Equipo asignado exitosamente' });
    });
});

// Reporte 4: Auditoría de Movimientos (CORREGIDO)
app.get('/api/reportes/auditoria', (req, res) => {
    const { inicio, fin } = req.query;
    
    let query = `
        SELECT 
            b.ID_LOG,
            b.FECHA,
            b.ACCION,
            b.ID_EQUIPO,
            b.ID_SALON,
            resp.NOMBRE AS ADMIN_NOMBRE
        FROM BITACORA_MOVIMIENTOS b
        LEFT JOIN RESPONSABLES resp ON b.ID_ADMIN = resp.ID_RESPONSABLE
    `;
    
    const params = [];

    if (inicio && fin) {
        // CORRECCIÓN: Aseguramos el espacio antes del WHERE y usamos la sintaxis correcta
        query += ' WHERE b.FECHA BETWEEN ? AND ?';
        // Agregamos horas para cubrir el día completo
        params.push(inicio + ' 00:00:00', fin + ' 23:59:59');
    }
    
    query += ' ORDER BY b.FECHA DESC LIMIT 100'; 

    connection.query(query, params, (err, results) => {
        if (err) {
            console.error('Error en reporte auditoria:', err);
            return res.status(500).json({ message: 'Error BD: ' + err.message });
        }
        res.json(results);
    });
});

// 3. API para la tabla SALONES (con filtros avanzados)
app.get('/api/salones', (req, res) => {
  const { edificio, planta_baja, con_pc, con_proyector } = req.query;

  // Consulta base
  let query = `
    SELECT s.*, e.NOMBRE as NOMBRE_EDIFICIO 
    FROM SALONES s 
    JOIN EDIFICIOS e ON s.ID_EDIFICIO = e.ID_EDIFICIO
    WHERE 1=1
  `;
  
  const params = [];

  // 1. Filtro por Edificio
  if (edificio) {
    query += ' AND s.ID_EDIFICIO = ?';
    params.push(edificio);
  }

  // 2. Filtro por Planta Baja (Piso 1)
  if (planta_baja === 'true') {
    query += ' AND s.PISO = 1';
  }

  // 3. Filtro "Con PC" (Subconsulta para verificar existencia)
  if (con_pc === 'true') {
    query += ` AND EXISTS (
      SELECT 1 FROM SALON_EQUIPOS se 
      JOIN EQUIPOS eq ON se.ID_EQUIPO = eq.ID_EQUIPO 
      WHERE se.ID_SALON = s.ID_SALON AND eq.TIPO = 'PC'
    )`;
  }

  // 4. Filtro "Con Proyector" (Subconsulta)
  if (con_proyector === 'true') {
    query += ` AND EXISTS (
      SELECT 1 FROM SALON_EQUIPOS se 
      JOIN EQUIPOS eq ON se.ID_EQUIPO = eq.ID_EQUIPO 
      WHERE se.ID_SALON = s.ID_SALON AND eq.TIPO = 'Proyector'
    )`;
  }

  connection.query(query, params, (err, results) => {
    if (err) {
      console.error('Error al ejecutar la consulta:', err);
      res.status(500).send('Error en la base de datos');
    } else {
      res.json(results);
    }
  });
});

// Endpoint para obtener horarios ocupados de un salón en una fecha específica
app.get('/api/reservas/ocupadas', (req, res) => {
    const { id_salon, fecha } = req.query;

    if (!id_salon || !fecha) {
        return res.status(400).json({ message: 'Faltan datos.' });
    }

    // Buscamos reservas activas (no canceladas) para ese salón y día
    const query = `
        SELECT HORARIO_ENTRADA, HORARIO_SALIDA 
        FROM RESERVACIONES 
        WHERE SALON = ? 
        AND FECHA = ? 
        AND STATUS != 'Cancelada'
    `;

    connection.query(query, [id_salon, fecha], (err, results) => {
        if (err) {
            console.error('Error al verificar disponibilidad:', err);
            return res.status(500).json({ message: 'Error BD' });
        }
        res.json(results);
    });
});
