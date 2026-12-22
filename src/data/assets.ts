import type { XAirTab } from '../types/mixer';

const BASE = '/assets/aistudio';

/**
 * Visually verified X-AIR Edit PNG icon paths in /public/assets/aistudio/.
 * Note: Filenames from upload do not always match image contents, so every
 * mapping below was verified against visual contact sheets.
 */
export const XAIR_ASSETS = {
  xAirLogo: `${BASE}/Effects_Devices_Tremolo_6dd4fc33.png`,
  cassetteDeck: `${BASE}/Effects_Devices_StereoDelay_3fd289fe.png`,
  geqStereoLabel: `${BASE}/tab_button_Matrix_on_e670f4e3.png`,
  geqDualLabel: `${BASE}/buttons_eqnum_lc_OFF_77794659.png`,
  hallFaderCap: `${BASE}/saveIconSelected_ccfdede2.png`,
} as const;

export const XAIR_TAB_ICONS: Record<XAirTab, { on: string; off: string }> = {
  mixer: {
    on: `${BASE}/VintageReverb_RedLED_On_0bcb4793.png`,
    off: `${BASE}/Effect_SI_units_dB_d61b6f86.png`,
  },
  channel: {
    on: `${BASE}/Effect_SI_units_clr_21aea987.png`,
    off: `${BASE}/XtecChickenHeadKnob_5a981a9c.png`,
  },
  input: {
    on: `${BASE}/LEDOff_34c7f503.png`,
    off: `${BASE}/BandSelectOn-Lo-Mid_3d4c4c27.png`,
  },
  gate: {
    on: `${BASE}/Fx_ContentArea_RevDelay_c1720b98.png`,
    off: `${BASE}/pasteOn_edd71f46.png`,
  },
  eq: {
    on: `${BASE}/HighTriangle_63e8e069.png`,
    off: `${BASE}/Effects_Devices_DualTubeStageOverdrive_A_6fc2b010.png`,
  },
  comp: {
    on: `${BASE}/FairComp_StereoBtnDown_8992fd23.png`,
    off: `${BASE}/FX_mode_dual_8a076e90.png`,
  },
  sends: {
    on: `${BASE}/FairComp_Background_499b274e.png`,
    off: `${BASE}/LeisureCompressor_LevelKnob_39c9ebb2.png`,
  },
  main: {
    on: `${BASE}/Fx_ContentArea_Time_ca1b2ec9.png`,
    off: `${BASE}/Enhancer_Label_B_1af3f6df.png`,
  },
  fx: {
    on: `${BASE}/Fx_ContentArea_RPlateSet_b7eb4c19.png`,
    off: `${BASE}/SonicMaxer_Knob_8b358042.png`,
  },
  meter: {
    on: `${BASE}/FlangerRotary_e3525975.png`,
    off: `${BASE}/VintageReverb_RedFader_aed9790e.png`,
  },
};

export const XAIR_UTIL_ICONS = {
  setup: {
    on: `${BASE}/FxRack240x67_6ac53246.png`,
    off: `${BASE}/Fx_ContentArea_GeqScrew_0c65e75c.png`,
  },
  inOut: {
    on: `${BASE}/Devices_ChorusAndChamber_8fbb9345.png`,
    off: `${BASE}/LargeFaderBackground_Geq_33e916d1.png`,
  },
  routing: {
    on: `${BASE}/LeisureCompressor_VU_2f8c30d9.png`,
    off: `${BASE}/BandSelectOff_8eb30868.png`,
  },
  prefs: {
    on: `${BASE}/Effects_Devices_Gated_601261e3.png`,
    off: `${BASE}/Hi-MidTriangle_d296af88.png`,
  },
  snapshots: {
    on: `${BASE}/GreenDigit_6_24c00b95.png`,
    off: `${BASE}/MeterScale48_04dfab77.png`,
  },
  fxRack: {
    on: `${BASE}/Fx_ContentArea_7Seg_3_9a5cf84c.png`,
    off: `${BASE}/Fx_ContentArea_GeqMaster_c6ca599c.png`,
  },
  monitor: {
    on: `${BASE}/BandSelectOn-Mid_a3f1ef23.png`,
    off: `${BASE}/Effect_SI_units_ft_f551887f.png`,
  },
  utility: {
    on: `${BASE}/FairComp_MidSides_4ccce3b0.png`,
    off: `${BASE}/DelayAndChorus_Rotary_9e2ca176.png`,
  },
  resize: {
    on: `${BASE}/button_A-B-L-R-M-S_a94e415a.png`,
    off: `${BASE}/Exciter_Label_A_78cebb38.png`,
  },
  save: {
    on: `${BASE}/Fx_ContentArea_fx5-8_0fae15f4.png`,
    off: `${BASE}/Effects_Devices_GuitarAmp_be8492c5.png`,
  },
  load: {
    on: `${BASE}/BandSelectOn-High_e6fdc29c.png`,
    off: `${BASE}/PrecisionLimiter_GRLed_4e45f65e.png`,
  },
  copy: {
    on: `${BASE}/GRLED-5_dab0b5d2.png`,
    off: `${BASE}/GuitarAmp_Button_Up_549b6037.png`,
  },
  paste: {
    on: `${BASE}/Effect_icons_38aba3b2.png`,
    off: `${BASE}/Effects_Devices_VintageReverb_70550d61.png`,
  },
  recorder: {
    on: `${BASE}/XtecRoundKnob_99f5ce1d.png`,
    off: `${BASE}/Effects_Devices_Phaser_8f52c9f5.png`,
  },
  power: {
    on: `${BASE}/GRLED-7_691b4d1c.png`,
    off: `${BASE}/Effect_names_big_8363d359.png`,
  },
} as const;

export const XAIR_STRIP_ICONS = {
  phantom48v: {
    on: `${BASE}/Effects_Devices_Geq_FaderCap_0ce9d8b4.png`,
    off: `${BASE}/DualFX_ChorusAndChamber_Rotary_20f79526.png`,
  },
  phase: {
    on: `${BASE}/FairComp_Middle_df84825c.png`,
    off: `${BASE}/DimC_Stereo_e843f7e2.png`,
  },
  link: {
    on: `${BASE}/LeisureCompressor_SwitchUp_b408ad87.png`,
    off: `${BASE}/Mood_RedLED_On_a66977a9.png`,
  },
  lowCut: {
    on: `${BASE}/XtecEQ1_Background_177b5a7d.png`,
    off: `${BASE}/SubOctaver_noLabel_beead8e5.png`,
  },
  fxInsert: {
    on: `${BASE}/VintRevFader_Background_Large_ab60cdb4.png`,
    off: `${BASE}/scales_eq_freq_7cbfba28.png`,
  },
  folder: {
    on: `${BASE}/powerOn_d2809028.png`,
    off: `${BASE}/UltimoCompressor_Background_b2bc5e9a.png`,
  },
  usb: {
    on: `${BASE}/BandLocked-High_4aabb4b7.png`,
    off: `${BASE}/MeterLEDOff-High_6ba53647.png`,
  },
  ad: {
    on: `${BASE}/3TapDelay_Rotary_15bc3988.png`,
    off: `${BASE}/LeisureCompressor_StereoLegend_41afecbd.png`,
  },
} as const;

export const XAIR_RACK_FACEPLATES = {
  subOctaver: `${BASE}/48VButtonOff_fee887ee.png`,
  stereoImager: `${BASE}/48vButton_unselected_326536b0.png`,
  dualPitch: `${BASE}/ChorusRotary_e55d7fc3.png`,
  edison: `${BASE}/Combinator_BLegend_72d89e42.png`,
  gatedReverb: `${BASE}/Effect_SI_units_Hz_c08b6b30.png`,
  exciter: `${BASE}/Effect_SI_units_ms_41abc5d2.png`,
  rotarySpeaker: `${BASE}/Effects_Devices_DualGuitarAmp_A_f1d87e74.png`,
  stereoExciter: `${BASE}/Effects_Devices_HallReverb_bd4d8cb8.png`,
  stereoPhaser: `${BASE}/Effects_DualPitch_Rotary_e53ad748.png`,
  rhythmDelay: `${BASE}/EnhancerRotary_924a024f.png`,
  chorusChamber: `${BASE}/Exciter_Switch_Off_5e4dbe67.png`,
  dualTubeOverdrive: `${BASE}/FairComp_Dual_f9f7bbbf.png`,
  flangerChamber: `${BASE}/FairComp_MS_fa2a2b56.png`,
  delayChorus: `${BASE}/FairComp_StereoBtnUp_ce8640ca.png`,
  moodFilter: `${BASE}/Fx_ContentArea_7Seg_4_1844bddb.png`,
  combinator: `${BASE}/Fx_ContentArea_7Seg_6_43de1a0b.png`,
  waveDesigner: `${BASE}/Fx_ContentArea_7Seg_dot_10be8da5.png`,
  stereoPitch: `${BASE}/Fx_ContentArea_DualGeq_cd68163e.png`,
  hallRoomReverb: `${BASE}/Fx_ContentArea_StereoGeq_7683b79e.png`,
  dualGuitarAmp: `${BASE}/Fx_ContentArea_VintRoomKnobL_65d92f6b.png`,
  plateReverb: `${BASE}/GreenDigit_0_b2b86d32.png`,
  stereoChorus: `${BASE}/GreenDigit_9_75dd7379.png`,
  deEsser: `${BASE}/HallReverb_FaderCap_21f7021f.png`,
  vintageReverb: `${BASE}/ImagerEdisonKnob_eea3ca88.png`,
  guitarAmp: `${BASE}/MeterLEDOn-Lo-Mid_d7d7fe86.png`,
  delayChamber: `${BASE}/MeterLEDOn-Low_f7298cb6.png`,
  stereoDelay: `${BASE}/RectangularMeterLedRed_On_6f4849ff.png`,
  tremolo: `${BASE}/Reverb-active-buttons_chamber_8f4e7eee.png`,
  delayFlanger: `${BASE}/Reverb-active-buttons_room_894b53b1.png`,
  stereoFlanger: `${BASE}/StereoDelayRotary_eee4fd83.png`,
  precisionLimiter: `${BASE}/TinyYellowLEDOn_a3cb866c.png`,
  dimensionalChorus: `${BASE}/UltimoCompressor_ThresholdKnob_716720fc.png`,
  threeTapDelay: `${BASE}/XtecAttSelKnob_a2f361c4.png`,
  tubeOverdrive: `${BASE}/XtecLampOff_0c517c5e.png`,
  stereoEnhancer: `${BASE}/XtecLegends_03cf8c46.png`,
  dualEnhancer: `${BASE}/globalOff_428f87a6.png`,
  fairComp: `${BASE}/globalOn_07eeac3f.png`,
  leisureComp: `${BASE}/lowCutButtonOff_bccea8eb.png`,
  reverseReverb: `${BASE}/powerOff_27a618a1.png`,
  ultimoComp: `${BASE}/sceneUndoOff_2280af36.png`,
  modulationDelay: `${BASE}/tab_button_FX_on_1156c1d3.png`,
  xtecEq5: `${BASE}/tab_button_Gate_on_2549e810.png`,
  xtecEq1: `${BASE}/tab_button_Talkback_on_65eb8a30.png`,
  soundMaxer: `${BASE}/tab_button_X32_off_cfd72031.png`,
} as const;
