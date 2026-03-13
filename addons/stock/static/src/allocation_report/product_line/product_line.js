import { computed, props, proxy, types, Component, signal } from "@odoo/owl";
import { Mutex } from "@web/core/utils/concurrency";
import { useService } from "@web/core/utils/hooks";

import { OutLine } from "../out_line/out_line";

export class ProductLine extends Component {
    static template = "stock.AllocationReport.ProductLine";
    static components = {
        OutLine,
    }

    props = props({
        line: types.object(),
    })

    rowSpan = computed(() => {
        let _rowSpan = this.state.outShown;
        if (this.state.outHidden) {
            _rowSpan += 1;
        }
        return _rowSpan;
    })

    setup() {
        this.ormService = useService("orm");
        this.actionService = useService("action");
        this.name = this.props.line.display_name;
        this.uom = this.props.line.uom;
        this.totalQty = this.props.line.total_qty;
        const needs = this.defineNeeds(this.props.line.needs);
        this.mutex = new Mutex();
        this.needs = needs.sort((needA, needB) => {
            const reservationA = needA.moves.some(move => move.is_reserved);
            const reservationB = needB.moves.some(move => move.is_reserved);
            return reservationB - reservationA;
        });

        this.sourceIds = this.props.line.move_ids;
        this.state = proxy({
            freeQty: this.props.line.free_qty,
            outHidden: 0,
            outShown: 0,
        });
        this.shareQuantity();
    }

    _getOperationKey(outMove) {
        let key = outMove.picking ? `stock.picking_${outMove.picking.id}` : "0";
        if (outMove.source) {
            key += `,${outMove.source.res_model}_${outMove.source.id}`;
        }
        return key;
    }

    defineNeeds(outMoves) {
        this.needsByOperations = this.needsByOperations || {};
        for (const outMove of outMoves) {
            let key = this._getOperationKey(outMove);
            if (!this.needsByOperations[key]) {
                this.needsByOperations[key] = {
                    allocateQuantity: 0,
                    moves: [],
                };
            } else {
                const moveIndex = this.needsByOperations[key].moves.findIndex(
                    move => move.id === outMove.id
                );
                if (moveIndex !== -1) {
                    this.needsByOperations[key].moves[moveIndex] = outMove;
                    continue;
                }
            }

            const currentNeed = this.needsByOperations[key]
            currentNeed.moves.push(outMove);
        }
        return Object.values(this.needsByOperations);
    }

    /**
     * Share available quantity between all needs.
     */
    shareQuantity() {
        this.state.outShown = 0;
        this.state.outHidden = 0;
        let quantityToAllocate = this.state.freeQty;
        for (const outLine of this.needs) {
            outLine.allocateQuantity = outLine.allocateQuantity || signal(0);
            outLine.isReserved = outLine.isReserved || signal(false);
            outLine.reservedQuantity = outLine.reservedQuantity || signal(0);

            let allocateQuantity = 0;
            let reservedQuantity = 0;
            let isReserved = false;
            for (const outMove of outLine.moves) {
                isReserved = isReserved || outMove.is_reserved || outMove.move_orig_ids.length;
                if (!outMove.is_reserved && quantityToAllocate > 0) {
                    const qtyForThisNeed = Math.min(quantityToAllocate, outMove.quantity);
                    allocateQuantity += qtyForThisNeed;
                    quantityToAllocate -= qtyForThisNeed;
                } else if (outMove.is_reserved) {
                    reservedQuantity += outMove.quantity;
                }
            }
            outLine.allocateQuantity.set(allocateQuantity);
            if (outLine.hidden === undefined) {
                // Set `hidden` only once to not override it when `shareQuantity` is called again.
                outLine.hidden = signal(!(allocateQuantity || reservedQuantity));
            }
            outLine.isReserved.set(isReserved);
            outLine.reservedQuantity.set(reservedQuantity);
            if (!outLine.hidden()) {
                this.state.outShown += 1;
            } else {
                this.state.outHidden += 1;
            }
        }
    }

    async updateMoveReservation() {
        this.mutex.exec(async () => await this._updateMoveReservation(...arguments));
    }

    async _updateMoveReservation(toReserve, outLine) {
        const outIds = outLine.moves().map(move => move.id);
        if (toReserve) {
            // Do the allocation.
            const notAssignedMoves = outLine.moves()
                .filter(move => !move.is_reserved && !move.move_orig_ids.length);
            const outDemandQty = notAssignedMoves.reduce((qty, move) => qty += move.quantity, 0);
            const quantityToReserve = Math.min(this.state.freeQty, outDemandQty);
            if (!quantityToReserve) {
                return; // Avoid useless RPC if nothing to reserve.
            }
            const updatedData = await this.ormService.call(
                "stock.allocation.report",
                "action_assign",
                [false, this.sourceIds, outIds, quantityToReserve],
            );
            this.sourceIds = updatedData.in_moves;
            this.synchroniseUpdatedMoves(updatedData.out_moves);
            this.state.freeQty -= quantityToReserve;
        } else {
            // Free allocated quantity.
            const quantityToFree = outLine.allocateQuantity() || outLine.moves().reduce(
                (qtySum, move) => qtySum + (move.is_reserved ? move.quantity : 0), 0
            );
            const updatedData = await this.ormService.call(
                "stock.allocation.report",
                "action_unassign",
                [false, this.sourceIds, outIds, quantityToFree],
            );
            this.sourceIds = updatedData.in_moves;
            this.synchroniseUpdatedMoves(updatedData.out_moves);
            // Take account of freed quantity.
            this.state.freeQty += updatedData.freed_quantity;
        }
        return this.shareQuantity();
    }

    /**
     * In order to display correct information after an allocation/desallocation,
     * this method updates stock moves' values with last fetched version.
     * @param {Array<Object>} updatedOutMoves
     */
    synchroniseUpdatedMoves(updatedOutMoves) {
        const key = this._getOperationKey(updatedOutMoves[0]);
        const needMoves = this.needsByOperations[key].moves;
        // Iterate on known moves in order to update them.
        for (let i = (needMoves.length - 1); i >= 0; i--) {
            const needMove = needMoves[i];
            let updated = false;
            for (let j = (updatedOutMoves.length - 1); j >= 0; j--) {
                const move = updatedOutMoves[j];
                if (needMove.id === move.id) {
                    // Update hte component's move values and remove if from `updatedOutMoves`.
                    Object.assign(needMove, move);
                    updatedOutMoves.splice(j, 1);
                    updated = true;
                }
            }
            if (!updated) {
                // The move wasn't found, which means it was probably merged so we remove it.
                needMoves.splice(i, 1);
            }
        }
        // All remaining `updatedOutMoves` are added (new moves, probably
        // created by split an existing move).
        if (updatedOutMoves.length) {
            needMoves.push(...updatedOutMoves);
        }
    }

    getOutLineProps(outLine) {
        const props = {
            ...outLine,
            availableQuantity: this.state.freeQty,
            hidden: outLine.hidden,
            moves: signal(outLine.moves),
            openRecord: this.props.openRecord,
            productUom: this.props.line.uom,
            updateMoveReservation: this.updateMoveReservation.bind(this),
        };
        return props;
    }

    onClickViewMore() {
        let countToDisplay = 5;
        for (const outLine of this.needs) {
            if (outLine.hidden()) {
                outLine.hidden.set(false);
                this.state.outHidden -= 1;
                this.state.outShown += 1;
                countToDisplay--;
            }
            if (!countToDisplay) {
                break;
            }
        }
    }

    async onClickForecast() {
        const action = await this.ormService.call(
            "stock.move",
            "action_product_forecast_report",
            [[this.props.line.move_ids[0]]],
        );

        return this.actionService.doAction(action);
    }
}
