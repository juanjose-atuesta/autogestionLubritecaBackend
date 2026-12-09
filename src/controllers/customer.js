const Customer = require("../models/customer");

// En pedidos.controller.js
const { notificar } = require('../../utils/sse');
//Creamos los metodos

const enteroDeQuery = (valor) => {
  if (valor === undefined || String(valor).trim() === '') return undefined;
  const numero = Number(valor);
  return Number.isInteger(numero) ? numero : null;
};

const getCustomers = (req, res) => {
  const numOrden = enteroDeQuery(req.query.numOrden);
  const numOrdenMin = enteroDeQuery(req.query.numOrdenMin);
  const numOrdenMax = enteroDeQuery(req.query.numOrdenMax);

  if ([numOrden, numOrdenMin, numOrdenMax].some(v => v === null)) {
    return res.status(400).send({
      status: "error",
      message: "numOrden debe ser un número entero"
    });
  }

  const filtro = {};
  if (numOrden !== undefined) {
    filtro.numOrden = numOrden;
  } else if (numOrdenMin !== undefined || numOrdenMax !== undefined) {
    filtro.numOrden = {};
    if (numOrdenMin !== undefined) filtro.numOrden.$gte = numOrdenMin;
    if (numOrdenMax !== undefined) filtro.numOrden.$lte = numOrdenMax;
  }

  Customer.find(filtro)
    .then(customers => {
      if (!customers) return res.status(404).send({
        status: "error",
        message: "No se encontraron clientes"
      });


      return res.status(200).send({
        status: "success",
        customers
      });

    })
    .catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al obtener los clientes"
      });
    });
}

const getCustomersPrincipalPanel = (req, res) => {
  Customer.find({ wasContacted: false })
    .then(customers => {
      if (!customers) return res.status(404).send({
        status: "error",
        message: "No se encontraron clientes"
      });


      return res.status(200).send({
        status: "success",
        customers
      });

    })
    .catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al obtener los clientes"
      });
    });
}

const getCustomersAll = (req, res) => {
  Customer.find()
    .then(customers => {
      if (!customers) return res.status(404).send({
        status: "error",
        message: "No se encontraron clientes"
      });

      return res.status(200).send({
        status: "success",
        customers
      });
    })
    .catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al obtener los clientes"
      });
    });
}

const addCustomer = (req, res) => {
  let body = req.body;
  let clienteToSave = new Customer(body);
  clienteToSave.save()
    .then(clienteSaved => {
      if (!clienteSaved) return res.status(404).send({
        status: "error",
        message: "No se pudo guardar el cliente"
      })
      notificar('cliente-creado', { id: clienteSaved.id, cliente: clienteSaved });
      return res.status(200).send({
        status: "success",
        clienteSaved
      });
    })
    .catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al guardar el cliente"
      });
    })
}

const listCustomersContacted = (req, res) => {
  Customer.find({ wasContacted: true })
    .then(customer => {
      if (!customer) return res.status(404).send({
        status: "error",
        message: "No se encontro el cliente"
      });
      return res.status(200).send({
        status: "success",
        customerList: customer
      });
    })
    .catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al obtener el cliente"
      });
    });
}

const editCustomer = (req, res) => {
  const id = req.params.id;
  const { name, telephone, plate, service, entryDate, nextContact, mileage, numOrden } = req.body;

  if (!id) {
    return res.status(400).send({
      status: "error",
      message: "No se proporcionó el id"
    });
  }

  const camposActualizar = { name, telephone, plate, service, entryDate, nextContact, mileage };
  if (numOrden !== undefined) camposActualizar.numOrden = numOrden;

  Customer.findOneAndUpdate(
    { id: id },
    { $set: camposActualizar },
    { new: true }
  )
    .then(customerUpdated => {
      if (!customerUpdated) return res.status(404).send({
        status: "error",
        message: "No se encontró el cliente"
      });
      notificar('cliente-editado', { id: customerUpdated.id, cliente: customerUpdated });
      return res.status(200).send({
        status: "success",
        customerUpdated
      });
    })
    .catch(err => res.status(500).send({
      status: "error",
      message: err.message
    }));
}


const toggleWasContacted = async (req, res) => {
  const id = req.params.id;
  try {
    const customer = await Customer.findOne({ id: id });
    if (!customer) {
      return res.status(404).send({
        status: "error",
        message: "No se encontro el cliente"
      });
    }
    // Cambia el valor al contrario
    customer.wasContacted = !customer.wasContacted;
    await customer.save();
    res.status(200).send({
      status: "success",
      customerUpdated: customer
    });

    // Notificar después de responder, con un pequeño delay
    setTimeout(() => {
      notificar('cliente-editado', { id: customer.id, cliente: customer });
    }, 100);
  } catch (e) {
    return res.status(500).send({
      status: "error",
      message: "Error al actualizar el cliente"
    });
  }
}

const toggleReservationConcluded = async (req, res) => {
  const id = req.params.id
  try {
    const customer = await Customer.findOne({ id: id });
    if (!customer) {
      return res.status(404).send({
        status: "error",
        message: "No se encontro el cliente"
      });
    }
    // Cambia el valor al contrario
    customer.reservationConcluded = true;
    await customer.save();
    res.status(200).send({
      status: "success",
      customerUpdated: customer
    });

    // Notificar después de responder, con un pequeño delay
    setTimeout(() => {
      notificar('cliente-editado', { id: customer.id, cliente: customer });
    }, 100);
  } catch (e) {
    return res.status(500).send({
      status: "error",
      message: "Error al actualizar el cliente"
    });
  }

}


const deleteCustomer = (req, res) => {
  let id = req.params.id;
  Customer.findOneAndDelete({ id: id })
    .then(customerDeleted => {
      if (!customerDeleted) return res.status(404).send({
        status: "error",
        message: "No se encontro el cliente"
      });
      notificar('cliente-eliminado', { id: customerDeleted.id, cliente: customerDeleted });
      return res.status(200).send({
        status: "success",
        customerDeleted
      });
    }).catch(e => {
      return res.status(500).send({
        status: "error",
        message: "Error al eliminar el cliente"
      });
    })
}
module.exports = {
  getCustomers, addCustomer, listCustomersContacted, editCustomer, toggleWasContacted, deleteCustomer, getCustomersPrincipalPanel, toggleReservationConcluded, getCustomersAll
};
