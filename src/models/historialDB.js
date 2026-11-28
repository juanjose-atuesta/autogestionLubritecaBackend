
//importamos la libreria moongose 

const { Schema, model } = require('mongoose');

//creamos el esquema 
const HistorialDBSchema = new Schema({
  name: {
    type: String,
    required: true,
    uppercase: true,
  },
  telephone: {
    type: String,
    required: true,

  },
  plate: {
    type: String,
    required: true,
    uppercase: true,
  },
  estate: {
    type: String,
    enum: ['HOY', 'ALDIA', 'VENCIDO'],
    default: 'ALDIA'
  },
  wasContacted: {
    type: Boolean,
    default: false
  },
  entryDate: {
    type: String,
    default: Date.year + '-' + (Date.month + 1) + '-' + Date.day,
  },
  nextContact: {
    type: String,
    default: "undefined",
    required: true
  },
  mileage: {
    type: String,
    required: true
  },
  service: {
    type: String,
    default: ""
  },
  createAt: {
    type: String,
  },
  updateAt: {
    type: String,
    default: "undefined"
  },
  id: {
    type: String,
    default: Date.now
  },
  numOrden: {
    type: Number,
    default: 0,
    validate: {
      validator: Number.isInteger,
      message: 'numOrden debe ser un número entero'
    }
  }
});

//exportamos el modelo
module.exports = model("HistorialDB", HistorialDBSchema, "historialDB");
