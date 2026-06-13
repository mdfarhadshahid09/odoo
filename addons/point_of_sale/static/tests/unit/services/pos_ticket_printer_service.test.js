import { expect, test } from "@odoo/hoot";
import { PosTicketPrinterService } from "@point_of_sale/app/services/pos_ticket_printer_service";

test("split tickets per product keeps combo children with their parent", () => {
    const service = Object.create(PosTicketPrinterService.prototype);
    const tickets = [
        {
            changes: {
                title: "NEW",
                data: [
                    {
                        uuid: "combo-parent",
                        basic_name: "Combo Meal",
                        combo_line_ids: [{ id: 1 }, { id: 2 }],
                    },
                    {
                        uuid: "combo-child-1",
                        basic_name: "Fries",
                        combo_line_ids: [],
                        combo_parent_uuid: "combo-parent",
                    },
                    {
                        uuid: "combo-child-2",
                        basic_name: "Drink",
                        combo_line_ids: [],
                        combo_parent_uuid: "combo-parent",
                    },
                    {
                        uuid: "regular-line",
                        basic_name: "Burger",
                        combo_line_ids: [],
                    },
                ],
            },
        },
    ];

    const result = service._splitTicketsPerProduct(tickets);

    expect(result).toHaveLength(2);
    expect(result[0].changes.data.map((line) => line.basic_name)).toEqual([
        "Combo Meal",
        "Fries",
        "Drink",
    ]);
    expect(result[1].changes.data.map((line) => line.basic_name)).toEqual(["Burger"]);
});

test("split tickets per product keeps combo children with parent even without combo_line_ids", () => {
    const service = Object.create(PosTicketPrinterService.prototype);
    const tickets = [
        {
            changes: {
                title: "NEW",
                data: [
                    {
                        uuid: "combo-parent",
                        basic_name: "Burger Menu Combo",
                        combo_line_ids: [],
                    },
                    {
                        uuid: "combo-child-1",
                        basic_name: "Cheese Burger",
                        combo_line_ids: [],
                        combo_parent_uuid: "combo-parent",
                    },
                    {
                        uuid: "combo-child-2",
                        basic_name: "Coca-Cola",
                        combo_line_ids: [],
                        combo_parent_uuid: "combo-parent",
                    },
                    {
                        uuid: "standalone",
                        basic_name: "Schweppes",
                        combo_line_ids: [],
                    },
                ],
            },
        },
    ];

    const result = service._splitTicketsPerProduct(tickets);

    expect(result).toHaveLength(2);
    expect(result[0].changes.data.map((line) => line.basic_name)).toEqual([
        "Burger Menu Combo",
        "Cheese Burger",
        "Coca-Cola",
    ]);
    expect(result[1].changes.data.map((line) => line.basic_name)).toEqual(["Schweppes"]);
});
