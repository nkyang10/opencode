import { Component, createResource } from "solid-js"
import { Button } from "@opencode/ui/button"
import { useDialog } from "@opencode/ui/context/dialog"
import { Dialog, DialogBody, DialogFooter, DialogHeader, DialogTitleGroup } from "@opencode/ui/dialog"
import { Select } from "@opencode/ui/select"
import { Switch } from "@opencode/ui/switch"
import { Textarea } from "@opencode/ui/textarea"
import { createCopyFeedback, writeClipboard } from "@opencode/session-ui/copy"
import { useLanguage } from "@/runtime/i18n/language"
import { usePlatform, type Platform } from "@/runtime/platform/platform"
import { useSettings } from "@/settings/model"
import { useSettingsSurface } from "@/settings/surface"
import { useGlobal } from "@/runtime/server/runtime"
import { ServerConnection } from "@/runtime/server/registry"
import { serverRelativeUrl } from "@/runtime/server/api"
import { showToast } from "@/shell/notifications/toast"
import { SettingsList } from "@/settings/list"
import { SettingsRow } from "@/settings/row"
import {
  createSoundSettingsController,
  soundOptions,
  type SoundSettingsController,
} from "@/settings/general/controllers"
import "@/settings/settings.css"

const copyText = (platform: Platform, text: string) =>
  platform.writeClipboardText ? platform.writeClipboardText(text).then(() => true) : writeClipboard(text)

const soundSettings = {
  agent: {
    action: "settings-sounds-agent",
    title: "settings.general.sounds.agent.title",
    description: "settings.general.sounds.agent.description",
  },
  permissions: {
    action: "settings-sounds-permissions",
    title: "settings.general.sounds.permissions.title",
    description: "settings.general.sounds.permissions.description",
  },
  questions: {
    action: "settings-sounds-questions",
    title: "settings.general.sounds.questions.title",
    description: "settings.general.sounds.questions.description",
  },
  errors: {
    action: "settings-sounds-errors",
    title: "settings.general.sounds.errors.title",
    description: "settings.general.sounds.errors.description",
  },
} as const

const SoundSetting: Component<{
  kind: "agent" | "permissions" | "questions" | "errors"
  channel: SoundSettingsController["agent"]
}> = (props) => {
  const language = useLanguage()
  const config = () => soundSettings[props.kind]

  return (
    <SettingsRow title={language.t(config().title)} description={language.t(config().description)}>
      <Select
        data-action={config().action}
        options={soundOptions}
        current={props.channel.current()}
        value={(option) => option.id}
        label={(option) => language.t(option.label)}
        onHighlight={props.channel.highlight}
        onSelect={props.channel.select}
        placement="bottom-end"
        gutter={6}
      />
    </SettingsRow>
  )
}

function DialogRss(props: { url: string }) {
  const language = useLanguage()
  const platform = usePlatform()
  const dialog = useDialog()
  const copy = createCopyFeedback({
    write: (text) => copyText(platform, text),
    onError: () =>
      showToast({ variant: "error", title: language.t("settings.general.notifications.rss.copyFailed") }),
  })

  return (
    <Dialog fit>
      <DialogHeader hideClose>
        <DialogTitleGroup
          title={language.t("settings.general.notifications.rss.dialog.title")}
          description={language.t("settings.general.notifications.rss.dialog.description")}
        />
      </DialogHeader>
      <DialogBody class="px-4 pb-2">
        <Textarea
          class="!w-full self-stretch"
          value={props.url}
          readOnly
          rows={3}
          autofocus
          spellcheck={false}
          aria-label={language.t("settings.general.notifications.rss.title")}
          onFocus={(event) => event.currentTarget.select()}
        />
      </DialogBody>
      <DialogFooter>
        <Button variant="neutral" icon={copy.copied() ? "check" : "copy"} onClick={() => copy.copy(props.url)}>
          {language.t(
            copy.copied()
              ? "settings.general.notifications.rss.copied"
              : "settings.general.notifications.rss.dialog.copyAll",
          )}
        </Button>
        <Button variant="contrast" onClick={() => dialog.close()}>
          {language.t("settings.general.notifications.rss.dialog.done")}
        </Button>
      </DialogFooter>
    </Dialog>
  )
}

const RssSetting: Component = () => {
  const language = useLanguage()
  const platform = usePlatform()
  const dialog = useDialog()
  const surface = useSettingsSurface()
  const global = useGlobal()
  const target = () => {
    const entry = surface.server()
    const connection = entry?.connection
    const base = connection ? ServerConnection.http(connection) : undefined
    const ctx = entry ? global.serverCtx(entry.key) : undefined
    return base && ctx ? { base, ctx } : undefined
  }
  const [rssUrl] = createResource(
    target,
    async (input) => {
      const body = await input.ctx.sdk.api.rss.url()
      return body.url ? serverRelativeUrl(input.base, body.url) : undefined
    },
    { initialValue: undefined },
  )
  const url = () => (rssUrl.state === "ready" || rssUrl.state === "refreshing" ? rssUrl.latest : undefined)
  const copy = createCopyFeedback({
    write: (text) => copyText(platform, text),
    onError: () =>
      showToast({ variant: "error", title: language.t("settings.general.notifications.rss.copyFailed") }),
  })

  const copyAndShow = () => {
    const value = url()
    if (!value) return
    copy.copy(value)
    void dialog.show(() => <DialogRss url={value} />)
  }

  return (
    <SettingsRow
      title={language.t("settings.general.notifications.rss.title")}
      description={language.t("settings.general.notifications.rss.description")}
    >
      <div data-action="settings-notifications-rss">
        <Button variant="outline" icon={copy.copied() ? "check" : "copy"} disabled={!url()} onClick={copyAndShow}>
          {language.t(
            copy.copied() ? "settings.general.notifications.rss.copied" : "settings.general.notifications.rss.copy",
          )}
        </Button>
      </div>
    </SettingsRow>
  )
}

export const SettingsNotifications: Component = () => {
  const language = useLanguage()
  const settings = useSettings()
  const sounds = createSoundSettingsController()

  return (
    <>
      <div class="settings-tab-header">
        <div class="settings-tab-header-row">
          <div class="flex flex-col gap-1">
            <h2 class="settings-tab-title">{language.t("settings.tab.notifications")}</h2>
            <span class="text-11-regular text-v2-text-text-muted">
              {language.t("settings.notifications.description")}
            </span>
          </div>
        </div>
      </div>

      <div class="settings-tab-body settings-tab-body--sectioned">
        <div class="settings-section">
          <h3 class="settings-section-title">{language.t("settings.general.section.notifications")}</h3>
          <SettingsList>
            <SettingsRow
              title={language.t("settings.general.notifications.agent.title")}
              description={language.t("settings.general.notifications.agent.description")}
            >
              <div data-action="settings-notifications-agent">
                <Switch
                  checked={settings.notifications.agent()}
                  onChange={(checked) => settings.notifications.setAgent(checked)}
                />
              </div>
            </SettingsRow>

            <SettingsRow
              title={language.t("settings.general.notifications.permissions.title")}
              description={language.t("settings.general.notifications.permissions.description")}
            >
              <div data-action="settings-notifications-permissions">
                <Switch
                  checked={settings.notifications.permissions()}
                  onChange={(checked) => settings.notifications.setPermissions(checked)}
                />
              </div>
            </SettingsRow>

            <SettingsRow
              title={language.t("settings.general.notifications.questions.title")}
              description={language.t("settings.general.notifications.questions.description")}
            >
              <div data-action="settings-notifications-questions">
                <Switch
                  hideLabel
                  checked={settings.notifications.questions()}
                  onChange={(checked) => settings.notifications.setQuestions(checked)}
                >
                  {language.t("settings.general.notifications.questions.title")}
                </Switch>
              </div>
            </SettingsRow>

            <SettingsRow
              title={language.t("settings.general.notifications.errors.title")}
              description={language.t("settings.general.notifications.errors.description")}
            >
              <div data-action="settings-notifications-errors">
                <Switch
                  checked={settings.notifications.errors()}
                  onChange={(checked) => settings.notifications.setErrors(checked)}
                />
              </div>
            </SettingsRow>

            <RssSetting />
          </SettingsList>
        </div>

        <div class="settings-section">
          <h3 class="settings-section-title">{language.t("settings.general.section.sounds")}</h3>
          <SettingsList>
            <SoundSetting kind="agent" channel={sounds.agent} />
            <SoundSetting kind="permissions" channel={sounds.permissions} />
            <SoundSetting kind="questions" channel={sounds.questions} />
            <SoundSetting kind="errors" channel={sounds.errors} />
            <SettingsRow
              title={language.t("settings.general.sounds.interface.title")}
              description={language.t("settings.general.sounds.interface.description")}
            >
              <div data-action="settings-sounds-interface">
                <Switch
                  checked={settings.sounds.interfaceEnabled()}
                  onChange={(checked) => settings.sounds.setInterfaceEnabled(checked)}
                />
              </div>
            </SettingsRow>
          </SettingsList>
        </div>
      </div>
    </>
  )
}
