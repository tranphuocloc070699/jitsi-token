Add Custom Plugin (token_affiliation)
# Create custom plugins folder (nếu chưa có)
mkdir -p ~/.jitsi-meet-cfg/prosody/prosody-plugins-custom

# Download plugin
cd ~/.jitsi-meet-cfg/prosody/prosody-plugins-custom

# Download
wget https://raw.githubusercontent.com/jitsi-contrib/prosody-plugins/main/token_affiliation/mod_token_affiliation.lua

# Hoặc tạo manually
nano mod_token_affiliation.lua