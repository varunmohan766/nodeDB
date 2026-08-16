// require('dotenv').config();

const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const authenticateToken = require('../../auth');

const pool = require('./db');

const router = express.Router();


/*================================================================================
Start Login
POST /api/testResto/login
=================================================================================*/
router.post('/login', async (req, res) => {
    try {

        const { username, password } = req.body;

        const [users] = await pool.execute(
            'SELECT * FROM users WHERE username = ?',
            [username]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: 'Invalid username or password'
            });
        }

        const user = users[0];

        const isValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isValid) {
            return res.status(401).json({
                message: 'Invalid username or password'
            });
        }

        const token = jwt.sign(
            {
                userId: user.id,
                username: user.username
            },
            process.env.JWT_SECRET,
            {
                expiresIn: '1h'
            }
        );

        res.json({
            token
        });

    } catch (err) {

        res.status(500).json({
            error: err.message
        });
    }
});
//======================== End Login =============================================

async function getOrderDetails(status) {
    // console.log("status:", status);
    let query = `
        SELECT 
            o.order_id, o.customer_name, o.mobile_number, o.order_status, 
            o.order_source, o.payment_status, o.address,
            i.item_id, i.food_items, i.quantity, i.price, i.isReady, i.inventory_id
        FROM order_master o
        JOIN order_child i ON o.order_id = i.order_id
        `;
    const params = [];
    const conditions = [];

        // if (orderId) {
        // conditions.push('o.order_id = ?');
        // params.push(orderId);
        // }
        // if (name) {
        // conditions.push('o.customer_name LIKE ?');
        // params.push(`%${name}%`);
        // }
        // if (mobile) {
        // conditions.push('o.mobile_number = ?');
        // params.push(mobile);
        // }
        // if (status) {
        // conditions.push('o.order_status = ?');
        // params.push(status);
        // }
    if (status) {
        if (Array.isArray(status)) {
            // Multiple statuses → use IN
            conditions.push(`o.order_status IN (${status.map(() => '?').join(',')})`);
            params.push(...status);
        } else {
            // Single status → use =
            conditions.push('o.order_status = ?');
            params.push(status);
        }
    }

    if (conditions.length > 0) {
        query += ' WHERE ' + conditions.join(' AND ');
    }

    const [rows] = await pool.execute(query, params);

    if (rows.length === 0) {
        return rows;
    }

        // Group rows into parent-child JSON
    const ordersMap = {};
    rows.forEach(r => {
        if (!ordersMap[r.order_id]) {
            ordersMap[r.order_id] = {
                id: r.order_id,
                customerName: r.customer_name,
                mobile: r.mobile_number,
                status: r.order_status,
                source: r.order_source,
                paymentStatus: r.payment_status,
                address: r.address,
                items: [],
                totalAmount: 0
            };
        }

        const itemTotal = r.price * r.quantity;
        ordersMap[r.order_id].totalAmount += itemTotal;

        ordersMap[r.order_id].items.push({
            id: r.item_id,
            name: r.food_items,
            qty: r.quantity,
            price: r.price,
            total: itemTotal,
            isReady: !!r.isReady,
            inventory_id: r.inventory_id
        });
    });

    const orders = Object.values(ordersMap);
    return orders;
}

async function getStockList() {
    let query = `
        SELECT 
            id, FoodItem, Quantity, Status, category, price, description, veg_nonveg
        FROM inventory
        `;
    const params = [];
    const conditions = [];
    const [rows] = await pool.execute(query);

    if (rows.length === 0) {
        return rows;
    }

    const stockArray = [];
    rows.forEach(r => {
        stockArray.push({
            id: r.id,
            Name: r.FoodItem,
            Description: r.description,
            Quantity: r.Quantity,
            Price: r.price,
            Status: r.Status,
            category:r.category,
            veg_nonveg: r.veg_nonveg
        });
    });

    return stockArray;
}
/*================================================================================
Start orderDetails
GET /api/testResto/orderDetails
get Order details
=================================================================================*/
router.get('/orderDetails', authenticateToken, async (req, res) => {
    const { status } = req.query;
    
    try {
    // console.log("res received:", res);
        const orders = await getOrderDetails(status);
        if (orders.length === 0) {
            return res.status(404).json({
                success: false,
                error: { code: 'ORDER_NOT_FOUND', message: 'No matching orders found' }
            });
        }

        res.status(200).json({ success: true, orderList: orders });

    } catch (err) {
        // logger.error('Error fetching orders', { error: err.message, stack: err.stack });
        res.status(500).json({
        success: false,
        error: { code: 'DB_QUERY_FAILED', message: 'Unable to fetch orders'+err }
        });
    }
    
});
//======================== End orderDetails =============================================

/*================================================================================
Start statusUpdate
PUT /api/testResto/statusUpdate/:id
=================================================================================*/
router.put('/statusUpdate/:id',authenticateToken, async (req, res) => {
    try {

        const { status } = req.body;// for update status value
        const {filterOrderStatus} = req.body;//for search filter
        const FormattedStatus = Object.keys(filterOrderStatus).filter(key => filterOrderStatus[key]);
        const id = req.params.id;
        // console.log("Orders req:", req.body);
        // console.log("Orders id:", id);
        // console.log("Orders status:", status);
        // console.log("Orders orderStatus:", orderStatus);

        const [result] = await pool.execute(
            'UPDATE order_master SET order_status = ? WHERE order_id = ?',
            [status, id]
        );
        //  console.log("filterOrderStatus:", FormattedStatus);
        const orders = await getOrderDetails(FormattedStatus);
        // const response = await fetch(`http://localhost:3000/orderDetails`);
        // const updated = await response.json();

        res.json({
            success: true,
            rowsAffected: result.affectedRows,
            orderList: orders
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
//======================== End statusUpdate =============================================

/*================================================================================
Start updateIsReady
PUT /api/testResto/updateIsReady/:id
=================================================================================*/
router.put('/updateIsReady/:id',authenticateToken, async (req, res) => {
    try {

        const { isReady } = req.body;
        const id = req.params.id;

        const [result] = await pool.execute(
            'UPDATE order_child SET isReady = ? WHERE item_id = ?',
            [isReady, id]
        );

        res.json({
            success: true,
            rowsAffected: result.affectedRows
        });

    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});
//======================== End updateIsReady =============================================

/*================================================================================
Start orderItemBatch
PUT /api/testResto/orderItemBatch/:id
create, update, delete --> Save order Item in DB using batch
=================================================================================*/
router.put('/orderItemBatch/:id',authenticateToken, async (req, res) => {
    const id = req.params.id;
    const { create = [], update = [], delete : del = [] } = req.body;
    const {filterOrderStatus} = req.body;//for search filter
    const FormattedStatus = Object.keys(filterOrderStatus).filter(key => filterOrderStatus[key]);
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // CREATE
        for (const item of create) {
            const [stock] = await connection.execute(
                "SELECT quantity FROM inventory WHERE id = ?",
                [item.inventory_id]
            );
            let stockQty = stock[0].Quantity;
            if (!stock || stockQty < item.qty) {
                throw new Error(`Insufficient stock for ${item.name}, available stock quantity${stockQty}`);
            }

            await connection.execute(
                "INSERT INTO order_child (food_items, quantity, price, isReady, order_id, inventory_id) VALUES (?, ?, ?, ?, ?, ?)",
                [item.name, item.qty, item.price, item.isReady, id, item.inventory_id]
            );

            await connection.execute(
                "UPDATE inventory SET quantity = quantity - ? WHERE id = ?",
                [item.qty, item.inventory_id]
            );            
        }

        // UPDATE
        for (const item of update) {
            // Get the old order record
            const [oldRows] = await connection.execute(
                "SELECT quantity FROM order_child WHERE item_id = ?",
                [item.id]
            );

            if (!oldRows || oldRows.length === 0) {
                throw new Error(`Order item ${item.id} or ${item.name} not found`);
            }

            const oldQty = parseInt(oldRows[0].quantity, 10);
            const newQty = parseInt(item.qty, 10);
            const diff = newQty - oldQty;
            
            // console.log("diff:", diff);
            // Need more stock → check availability
            const [stock] = await connection.execute(
                "SELECT Quantity FROM inventory WHERE id = ?",
                [item.inventory_id]
            );            

            if (diff > 0) {
                let stockQty = stock[0].Quantity;
                if (!stock || stockQty < diff) {
                    throw new Error(`Insufficient stock for ${item.name}, available quantity ${stockQty}`);
                }
                // Reduce stock
                await connection.execute(
                    "UPDATE inventory SET Quantity = Quantity - ? WHERE id = ?",
                    [diff, item.inventory_id]
                );
            } else if (diff < 0) {
                // Quantity reduced → restore stock
                await connection.execute(
                    "UPDATE inventory SET Quantity = Quantity + ? WHERE id = ?",
                    [Math.abs(diff), item.inventory_id]
                );
            }

            // Finally update the order item
            await connection.execute(
                "UPDATE order_child SET food_items = ?, quantity = ?, price = ?, isReady = ? WHERE item_id = ?",
                [item.name, item.qty, item.price, item.isReady, item.id]
            );
        }

        // DELETE
        for (const item of del) {

            const [deleted] = await connection.execute(
                "SELECT inventory_id, quantity FROM order_child WHERE item_id = ?",
                [item.id]
            );
            if (deleted) {
                await connection.execute("DELETE FROM order_child WHERE item_id = ?", [item.id]);

                // restore stock
                await connection.execute(
                    "UPDATE inventory SET Quantity = Quantity + ? WHERE id = ?",
                    [deleted[0].quantity, deleted[0].inventory_id]
                );
            }
                        
        }
        await connection.commit();
        const orders = await getOrderDetails(FormattedStatus);
        
        res.status(200).json({
            success: true,
            message: "Batch operation completed successfully",
            orderList: orders
        });





        // const { oPayload } = req.body;
        // const FormattedStatus = Object.keys(filterOrderStatus).filter(key => filterOrderStatus[key]);
        
        // console.log("Orders req:", req.body);
        // console.log("Orders id:", id);
        // console.log("Orders status:", status);
        // console.log("Orders orderStatus:", orderStatus);

        /*const [result] = await pool.execute(
            'UPDATE order_master SET order_status = ? WHERE order_id = ?',
            [status, id]
        );
        //  console.log("filterOrderStatus:", FormattedStatus);
        const orders = await getOrderDetails(FormattedStatus);
        // const response = await fetch(`http://localhost:3000/orderDetails`);
        // const updated = await response.json();

        res.json({
            success: true,
            rowsAffected: result.affectedRows,
            orderList: orders
        });*/

    } catch (err) {
        await connection.rollback();
        console.error("Batch operation failed:", err);
        res.status(500).json({
        success: false,
        error: {
            code: "BATCH_OPERATION_FAILED",
            message: "Unable to process batch: " + err.message
        }
        });
        // res.status(500).json({ error: err.message });
    } finally {
        connection.release();
    }
});
//======================== End orderItemBatch =============================================

/*================================================================================
Start stockList
GET /api/testResto/stockList
get Stock List
=================================================================================*/
router.get('/stockList', authenticateToken, async (req, res) => {
    const { status } = req.query;
    
    try {
    // console.log("res received:", res);
        const stockArray = await getStockList(status);
        if (stockArray.length === 0) {
            return res.status(404).json({
                success: false,
                error: { code: 'STOCK_NOT_FOUND', message: 'No stock found' }
            });
        }

        res.status(200).json({ success: true, stockList: stockArray });

    } catch (err) {
        // logger.error('Error fetching orders', { error: err.message, stack: err.stack });
        res.status(500).json({
        success: false,
        error: { code: 'DB_QUERY_FAILED', message: 'Unable to fetch stock'+err }
        });
    }
    
});
//======================== End stockList =============================================

/*================================================================================
Start stockBatch
PUT /api/testResto/stockBatch
create, update, delete --> Save Stock in DB using batch
=================================================================================*/
router.put('/stockBatch',authenticateToken, async (req, res) => {
    // const id = req.params.id;
    const { create = [], update = [], delete : del = [] } = req.body;
    // const {filterOrderStatus} = req.body;//for search filter
    // const FormattedStatus = Object.keys(filterOrderStatus).filter(key => filterOrderStatus[key]);
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // CREATE in parallel
        if (create?.length) {
            await Promise.all(
            create.map(item =>
                connection.execute(
                    "INSERT INTO inventory (FoodItem, Quantity, Status, category, price, description, veg_nonveg) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [item.Name, item.Quantity, item.Status, item.category, item.Price, item.Description, item.veg_nonveg]
                )
            )
            );
        }

        // UPDATE in parallel
        if (update?.length) {
            await Promise.all(
            update.map(item =>
                connection.execute(
                    "UPDATE inventory SET FoodItem = ?, Quantity = ?, Status = ?, category = ?, price = ?, description = ?, veg_nonveg = ? WHERE id = ?",
                    [item.Name, item.Quantity, item.Status, item.category, item.Price, item.Description, item.veg_nonveg, item.id]
                )
            )
            );
        }

        // DELETE in parallel
        if (del?.length) {
            await Promise.all(
            del.map(item =>
                connection.execute("DELETE FROM inventory WHERE id = ?", [item.id])
            )
            );
        }
        /*// CREATE
        for (const item of create) {
             await connection.execute(
                "INSERT INTO inventory (FoodItem, Quantity, Status, category, price, description, veg_nonveg) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [item.Name, item.Quantity, item.Status, item.category, item.Price, item.Description, item.veg_nonveg]
            );           
        }

        // UPDATE
        for (const item of update) {
            await connection.execute(
                "UPDATE inventory SET FoodItem = ?, Quantity = ?, Status = ?, category = ?, price = ?, description = ?, veg_nonveg = ? WHERE id = ?",
                [item.Name, item.Quantity, item.Status, item.category, item.Price, item.Description, item.veg_nonveg, item.id]
            );
        }

        // DELETE
        for (const item of del) {
            await connection.execute("DELETE FROM inventory WHERE id = ?", [item.id]);
        }*/
       await connection.commit();
        const stock = await getStockList();
        
        console.error("Stock:", stock);
        
        res.status(200).json({
            success: true,
            message: "Batch operation completed successfully",
            stockList: stock
        });

    } catch (err) {
        await connection.rollback();
        console.error("Batch operation failed:", err);
        res.status(500).json({
        success: false,
        error: {
            code: "BATCH_OPERATION_FAILED",
            message: "Unable to process batch: " + err.message
        }
        });
        // res.status(500).json({ error: err.message });
    } finally {
        connection.release();
    }
});
//======================== End stockBatch =============================================
module.exports = router;