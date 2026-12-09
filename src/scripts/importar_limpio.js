const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const mongoose = require('mongoose');

const User = require(path.join(__dirname, '..', 'models', 'user'));
const Customer = require(path.join(__dirname, '..', 'models', 'customer'));

const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/autogestionLubritecaDB';

function rutaExcel() {
  const candidatos = [
    process.env.EXCEL_PATH,
    path.join(__dirname, '..', '..', 'Limpio.xlsx'),
    path.join(__dirname, '..', '..', '..', 'Limpio.xlsx')
  ].filter(Boolean);
  const encontrado = candidatos.find(r => fs.existsSync(r));
  if (!encontrado) throw new Error(`No se encontró Limpio.xlsx. Buscado en: ${candidatos.join(' | ')}`);
  return encontrado;
}

function texto(valor) {
  return valor === null || valor === undefined ? '' : String(valor).trim();
}

function normalizarEncabezado(valor) {
  return texto(valor).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

function soloDigitos(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(Math.trunc(valor));
  return texto(valor).replace(/\D/g, '');
}

function entero(valor) {
  const match = texto(valor).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  return match ? Math.trunc(Number(match[0])) : undefined;
}

function numero(valor) {
  const match = texto(valor).replace(',', '.').match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : 0;
}

function dosDigitos(n) {
  return String(n).padStart(2, '0');
}

function fechaISO(valor) {
  if (valor && typeof valor.getTime === 'function' && !isNaN(valor.getTime())) {
    return `${valor.getUTCFullYear()}-${dosDigitos(valor.getUTCDate())}-${dosDigitos(valor.getUTCMonth() + 1)}`;
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    const fecha = new Date(Math.round((valor - 25569) * 86400000));
    if (!isNaN(fecha.getTime())) {
      return `${fecha.getUTCFullYear()}-${dosDigitos(fecha.getUTCMonth() + 1)}-${dosDigitos(fecha.getUTCDate())}`;
    }
  }
  const s = texto(valor);
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const barra = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (barra) return `${barra[3]}-${dosDigitos(barra[2])}-${dosDigitos(barra[1])}`;
  return '';
}

function esFechaValida(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [anio, mes, dia] = iso.split('-').map(Number);
  const fecha = new Date(anio, mes - 1, dia);
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia;
}

function sumarMeses(iso, meses) {
  if (!esFechaValida(iso) || !meses) return iso;
  const [anio, mes, dia] = iso.split('-').map(Number);
  const fraccion = meses - Math.floor(meses);
  const total = mes - 1 + Math.floor(meses);
  const anioFinal = anio + Math.floor(total / 12);
  const mesFinal = ((total % 12) + 12) % 12;
  const diaFinal = Math.min(dia, new Date(anioFinal, mesFinal + 1, 0).getDate());
  const fecha = new Date(anioFinal, mesFinal, diaFinal);
  if (fraccion > 0) fecha.setDate(fecha.getDate() + Math.round(fraccion * 30));
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

function kilometraje(valor) {
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(Math.trunc(valor));
  let s = texto(valor);
  if (!s) return '.';
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  else s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? String(Math.trunc(n)) : '.';
}

const ALIAS = {
  correo: ['correo', 'email'],
  numeroAlerta: ['numeroalerta', 'alerta', 'numeroorden'],
  fechaIngreso: ['fechaingreso'],
  cedula: ['cedula'],
  nombre: ['nombre'],
  telefono: ['numerotelefonico', 'telefono'],
  placa: ['placa'],
  tiempo: ['tiempo'],
  kilometraje: ['kilometraje', 'km']
};

const FALLBACK = {
  correo: 1,
  numeroAlerta: 2,
  fechaIngreso: 3,
  cedula: 4,
  nombre: 5,
  telefono: 6,
  placa: 7,
  tiempo: 8,
  kilometraje: 9
};

function columnas(ws) {
  const porNombre = {};
  ws.getRow(1).eachCell((cell, col) => {
    const clave = normalizarEncabezado(cell.value);
    if (clave) porNombre[clave] = col;
  });
  const resultado = {};
  for (const [campo, alias] of Object.entries(ALIAS)) {
    resultado[campo] = alias.map(a => porNombre[a]).find(Boolean) || FALLBACK[campo];
  }
  return resultado;
}

function leerFilas(ws, col) {
  const filas = [];
  let omitidas = 0;

  ws.eachRow({ includeEmpty: false }, (row, numeroFila) => {
    if (numeroFila === 1) return;

    const cedula = soloDigitos(row.getCell(col.cedula).value);
    const nombre = texto(row.getCell(col.nombre).value).toUpperCase();
    const telefono = soloDigitos(row.getCell(col.telefono).value);
    const entryDate = fechaISO(row.getCell(col.fechaIngreso).value);
    const placa = texto(row.getCell(col.placa).value).toUpperCase();

    if (!cedula || !nombre || !telefono || !esFechaValida(entryDate)) {
      omitidas++;
      return;
    }

    const correo = texto(row.getCell(col.correo).value);
    const numeroAlerta = entero(row.getCell(col.numeroAlerta).value);
    const numOrden = numeroAlerta !== undefined ? String(numeroAlerta) : '0000';
    const meses = numero(row.getCell(col.tiempo).value);

    filas.push({
      cedula,
      nombre,
      telefono,
      placa,
      entryDate,
      email: correo.includes('@') ? correo : '',
      idAlerta: numeroAlerta !== undefined ? String(numeroAlerta) : `${cedula}-${placa}`,
      numOrden,
      nextContact: sumarMeses(entryDate, meses),
      mileage: kilometraje(row.getCell(col.kilometraje).value)
    });
  });

  return { filas, omitidas };
}

(async () => {
  const ruta = rutaExcel();
  await mongoose.connect(MONGO_URI);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(ruta);
  const ws = wb.getWorksheet(1);
  if (!ws) throw new Error('El archivo no contiene hojas');

  const { filas, omitidas } = leerFilas(ws, columnas(ws));

  let usuariosCreados = 0;
  let usuariosExistentes = 0;
  let alertasCreadas = 0;
  let alertasOmitidas = 0;
  let errores = 0;

  const cedulasVistas = new Set();
  for (const fila of filas) {
    try {
      if (cedulasVistas.has(fila.cedula)) {
        usuariosExistentes++;
        continue;
      }
      cedulasVistas.add(fila.cedula);

      const existe = await User.findOne({ id: fila.cedula }).lean();
      if (existe) {
        usuariosExistentes++;
        continue;
      }

      await User.create({
        id: fila.cedula,
        name: fila.nombre,
        telephone: fila.telefono,
        registrationDay: fila.entryDate,
        email: fila.email
      });
      usuariosCreados++;
    } catch (e) {
      errores++;
      console.error(`Usuario ${fila.cedula}: ${e.message}`);
    }
  }

  const idsVistos = new Set();
  for (const fila of filas) {
    try {
      if (idsVistos.has(fila.idAlerta)) {
        alertasOmitidas++;
        continue;
      }
      idsVistos.add(fila.idAlerta);

      const existe = await Customer.findOne({ id: fila.idAlerta }).lean();
      if (existe) {
        alertasOmitidas++;
        continue;
      }

      await Customer.create({
        id: fila.idAlerta,
        name: fila.nombre,
        telephone: fila.telefono,
        plate: fila.placa,
        service: 'Cambio de Aceite',
        entryDate: fila.entryDate,
        nextContact: fila.nextContact,
        mileage: fila.mileage,
        numOrden: fila.numOrden,
        createAt: fila.entryDate
      });
      alertasCreadas++;
    } catch (e) {
      errores++;
      console.error(`Alerta ${fila.idAlerta}: ${e.message}`);
    }
  }

  console.log(`Archivo: ${ruta}`);
  console.log(`Filas válidas: ${filas.length} | omitidas por datos incompletos: ${omitidas}`);
  console.log(`Usuarios creados: ${usuariosCreados} | ya existentes: ${usuariosExistentes}`);
  console.log(`Alertas creadas: ${alertasCreadas} | omitidas: ${alertasOmitidas}`);
  console.log(`Errores: ${errores}`);
})()
  .catch(e => {
    console.error('Error general:', e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
