import { Component, signal } from "@odoo/owl";

export class CallDebriefMediaControls extends Component {
    static template = "mail.CallDebriefMediaControls";
    static props = {
        isPlaying: { type: Boolean },
        volume: Number,
        isMuted: Boolean,
        playbackRate: Number,
        playbackRates: Array,
        currentTime: Number,
        totalDuration: Number,
        media: { type: Object, optional: true },
        onTogglePlay: Function,
        onSeek: Function,
        onSetPlaybackRate: Function,
        onSetVolume: Function,
        onToggleMute: Function,
        feedback: { type: Object, optional: true },
    };

    setup() {
        this.isVolumeSliderVisible = signal(false);
    }

    get volumeIconClass() {
        if (this.props.isMuted || this.props.volume === 0) {
            return "fa fa-volume-off";
        }
        if (this.props.volume < 0.5) {
            return "fa fa-volume-down";
        }
        return "fa fa-volume-up";
    }

    showVolumeSlider() {
        this.isVolumeSliderVisible.set(true);
    }

    hideVolumeSlider() {
        this.isVolumeSliderVisible.set(false);
    }
}
