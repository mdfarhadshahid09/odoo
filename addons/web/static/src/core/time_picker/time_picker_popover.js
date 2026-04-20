import { Component } from "@odoo/owl";
import { TimePicker } from "./time_picker";

/**
 * @typedef {import("./time_picker").TimePickerProps} TimePickerProps
 *
 * @typedef TimePickerPopoverProps
 * @property {() => void} close
 * @property {TimePickerProps} pickerProps
 */

/** @extends {Component<TimePickerPopoverProps>} */
export class TimePickerPopover extends Component {
    static components = { TimePicker };

    static props = {
        close: Function, // Given by the Popover service
        pickerProps: { type: Object, shape: TimePicker.props },
    };

    static template = "web.TimePickerPopover";
}
